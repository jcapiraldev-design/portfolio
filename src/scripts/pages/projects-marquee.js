/*
 * Projects page showcase: the projects that match the current search and filter,
 * shown in moving rows.
 *
 *   - Layout: three rows when there are enough projects (the top and bottom rows
 *     curve like the inside of a cylinder, larger at both ends; the middle row is
 *     straight), two curved rows for fewer, one straight row for fewer still, and a
 *     still, centered set of cards when there are too few to fill a row.
 *   - Click (or tap, or press Enter on) a card: the rows ease to a stop and that
 *     project comes to the center with its details. With a mouse, click it again to
 *     visit the site; on touch screens, tap "Visit site" (a double-tap never opens
 *     the site).
 *     Close with the × button, a click outside, or Escape.
 *   - Every row can be dragged or flicked sideways (mouse, finger, or a sideways
 *     trackpad swipe) to browse quickly: it follows the pointer, the other rows follow
 *     slightly, cards lean into fast motion, and a flick glides on with momentum
 *     before settling back to the cruising speed. The rows also slow down while the
 *     mouse is over them, so cards are easy to aim at.
 *   - "Reduce motion": the rows stay still and can be scrolled sideways.
 *
 * Returns { update(list) }, which pages/projects.js calls whenever the results change.
 */

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function wallImage(src) {
  return src.replace(/\/projects\/([^/]+)$/, "/projects/wall/$1");
}
function thumbImage(src) {
  return src.replace(/\/projects\/([^/]+)$/, "/projects/thumbs/$1");
}

var SPEEDS = [26, 22, 24];

export function initProjectsMarquee() {
  var section = document.getElementById("pm");
  var rowsEl = document.getElementById("pm-rows");
  var spot = document.getElementById("pm-spot");
  var spotLink = document.getElementById("pm-spot-link");
  var closeBtn = document.getElementById("pm-spot-close");
  if (!section || !rowsEl || !spot || !spotLink) return { update: function () {} };

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var list = [];
  var key = "";
  var rows = []; // per moving row: { cards, offset, speed, dir, shape }
  var running = false;
  var visible = true;
  var last = 0;
  var metrics = { width: 0, cardW: 0 };
  var current = null;
  var opener = null;
  var openedAt = 0;

  /* ---------- Full width beside the sidebar (the whole screen on phones) ---------- */
  function fullWidth() {
    section.style.marginLeft = "";
    section.style.width = "";
    var box = section.getBoundingClientRect();
    var side = document.querySelector(".side");
    var sideRect = side ? side.getBoundingClientRect() : null;
    var sideFixed = side && getComputedStyle(side).position === "fixed";
    var left = sideRect && !sideFixed && sideRect.width < window.innerWidth ? sideRect.right : 0;
    var right = document.documentElement.clientWidth;
    section.style.marginLeft = left - box.left + "px";
    section.style.width = right - left + "px";
    metrics.width = right - left;
  }

  function cardHtml(p, copy) {
    var i = list.indexOf(p);
    return (
      '<a class="pm-card" href="' +
      esc(p.url) +
      '" target="_blank" rel="noopener" data-i="' +
      i +
      '"' +
      (copy ? ' tabindex="-1" aria-hidden="true"' : "") +
      // The image loads when the card first comes near the screen (see frame below),
      // so the page doesn't download every screenshot up front
      '><span class="pm-shot"><img data-src="' +
      esc(wallImage(p.image)) +
      '" alt="" width="360" height="225" decoding="async"></span><span class="pm-cap"><b>' +
      esc(p.name) +
      "</b><span>" +
      esc(p.type) +
      "</span></span></a>"
    );
  }

  function gap() {
    return window.matchMedia("(max-width: 600px)").matches ? 24 : 40;
  }

  function cardWidth() {
    return window.matchMedia("(max-width: 600px)").matches ? 150 : 220;
  }

  /* ---------- Build the layout for the current list ---------- */
  function build() {
    hideSpot(true);
    fullWidth();
    metrics.cardW = cardWidth();
    metrics.gap = gap();
    var step = metrics.cardW + metrics.gap;
    var n = list.length;
    section.hidden = n === 0;
    section.classList.remove("pm-static", "pm-flat", "pm-rows-1", "pm-rows-2", "pm-rows-3");
    rows = [];
    if (!n) {
      rowsEl.innerHTML = "";
      return;
    }

    // Cards needed so a row fills the screen and loops without a gap
    var perRow = Math.ceil(metrics.width / step) + 1;
    var count = n >= perRow * 3 ? 3 : n >= perRow * 2 ? 2 : n >= perRow ? 1 : 0;

    if (count === 0 || reduceMotion) {
      // Too few to fill a row (or "reduce motion"): still cards, centered or scrollable
      section.classList.add(count === 0 ? "pm-static" : "pm-flat");
      var groups = count === 0 ? [list] : split(list, count);
      rowsEl.innerHTML = groups
        .map(function (g) {
          return (
            '<div class="pm-row"><div class="pm-track"><div class="pm-set">' +
            g
              .map(function (p) {
                return cardHtml(p);
              })
              .join("") +
            "</div></div></div>"
          );
        })
        .join("");
      Array.prototype.forEach.call(rowsEl.querySelectorAll("img[data-src]"), function (img) {
        img.loading = "lazy";
        img.src = img.getAttribute("data-src");
      });
      section.classList.add("pm-built");
      stop();
      return;
    }

    section.classList.add("pm-rows-" + count, "pm-built");
    var shapes =
      count === 3 ? ["inside", "straight", "inside"] : count === 2 ? ["inside", "inside"] : ["straight"];
    var groups2 = split(list, count);
    rowsEl.innerHTML = groups2
      .map(function (g, r) {
        var items = g
          .map(function (p) {
            return cardHtml(p);
          })
          .join("");
        var copy = g
          .map(function (p) {
            return cardHtml(p, true);
          })
          .join("");
        return (
          '<div class="pm-row pm-' + shapes[r] + '"><div class="pm-track">' + items + copy + "</div></div>"
        );
      })
      .join("");
    rows = Array.prototype.map.call(rowsEl.querySelectorAll(".pm-row"), function (el, r) {
      var dir = r % 2 === 0 ? -1 : 1;
      return {
        el: el,
        cards: el.querySelectorAll(".pm-card"),
        offset: 0,
        dir: dir,
        base: SPEEDS[r],
        v: dir * SPEEDS[r], // current velocity in pixels per second (negative moves left)
        dragging: false,
        shape: shapes[r],
      };
    });
    start();
  }

  function split(items, count) {
    var out = [];
    for (var r = 0; r < count; r++) out.push([]);
    items.forEach(function (p, i) {
      out[i % count].push(p);
    });
    return out;
  }

  /* ---------- Animation: every card placed and shaped each frame ---------- */
  function start() {
    if (running || !visible) return;
    running = true;
    last = 0;
    requestAnimationFrame(frame);
  }
  function stop() {
    running = false;
  }

  function frame(t) {
    if (!running) return;
    var dt = last ? Math.min((t - last) / 1000, 0.05) : 0;
    last = t;
    var focused = section.classList.contains("is-focused");
    var hovering = section.classList.contains("is-hovering");
    var width = metrics.width;
    var half = width / 2;
    var cardW = metrics.cardW;
    var step = cardW + (metrics.gap || 40);

    rows.forEach(function (row) {
      var cards = row.cards;
      var count = cards.length;
      if (!count) return;
      // The loop holds every card and its copy, so cards only wrap far off screen
      var total = step * count;

      if (!row.dragging) {
        var target = focused ? 0 : row.dir * row.base * (hovering ? 0.3 : 1);
        if (row.coasting && !focused) {
          // After a flick: glide on with friction, like sliding on water...
          row.v *= Math.exp(-dt * 1.35);
          if (Math.abs(row.v) < row.base * 1.5) row.coasting = false;
        } else {
          // ...then settle smoothly back to the cruising speed (slower while the mouse
          // is over the showcase, stopped while a project is open)
          row.coasting = false;
          row.v += (target - row.v) * (1 - Math.exp(-dt * 2.2));
        }
        row.offset += row.v * dt;
      }
      row.offset %= total;

      // Cards lean into the motion when the row moves fast (dragging or flicking),
      // and straighten as it slows down
      var fast = Math.abs(row.v) > row.base * 2.5 ? row.v : 0;
      var lean = Math.max(-10, Math.min(10, -fast / 160));
      row.lean = (row.lean || 0) + (lean - (row.lean || 0)) * (1 - Math.exp(-dt * 10));
      var leanCss = Math.abs(row.lean) > 0.05 ? " skewX(" + row.lean.toFixed(2) + "deg)" : "";
      var press0 = row.dragging ? " scale(0.97)" : "";

      for (var i = 0; i < count; i++) {
        var p = (i * step + row.offset) % total;
        if (p < 0) p += total;
        var x0 = p - total / 2 + half - cardW / 2;
        var center = x0 + cardW / 2;
        var d = (center - half) / half; // -1 at the left edge, 1 at the right edge
        var el = cards[i];
        if (d < -1.45 || d > 1.45) {
          // Far off screen: taken out of rendering entirely (much less work per frame)
          if (!el.__hidden) {
            el.style.display = "none";
            el.__hidden = true;
          }
          continue;
        }
        if (el.__hidden) {
          el.style.display = "";
          el.__hidden = false;
        }
        if (!el.__loaded) {
          var img = el.querySelector("img[data-src]");
          if (img) img.src = img.getAttribute("data-src");
          el.__loaded = true;
        }
        var tx = x0;
        if (row.shape === "inside") {
          // Inside of a cylinder: cards grow, turn inward, and spread out toward both
          // ends (gentler on narrow screens, so cards don't crowd)
          var k = Math.max(0.4, Math.min(1, width / 1100));
          var ad = Math.min(Math.abs(d), 1.2);
          var scale = 1 + 0.5 * k * ad * ad;
          var turn = -d * 30 * (0.5 + 0.5 * k);
          tx = x0 + (center - half) * 0.28 * k * ad * ad;
          el.style.transform =
            "translate3d(" +
            tx.toFixed(2) +
            "px, 0, 0) rotateY(" +
            turn.toFixed(2) +
            "deg) scale(" +
            scale.toFixed(4) +
            ")" +
            leanCss +
            press0;
          var z = Math.round(ad * 20);
          if (el.__z !== z) {
            el.style.zIndex = z;
            el.__z = z;
          }
        } else {
          el.style.transform = "translate3d(" + tx.toFixed(2) + "px, 0, 0)" + leanCss + press0;
        }
        // Remember where the card is drawn, for picking it on click
        el.__x = tx;
      }
    });
    requestAnimationFrame(frame);
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible && rows.length) start();
      else if (!visible) stop();
    }).observe(section);
  }

  var resizeTimer = null;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      var before = metrics.width;
      fullWidth();
      if (Math.abs(before - metrics.width) > 40 || metrics.cardW !== cardWidth()) build();
    }, 150);
  });

  /* ---------- Centered project (opened by a click) ---------- */
  function showSpot(cardEl) {
    var p = list[+cardEl.getAttribute("data-i")];
    if (!p) return;
    if (current) current.classList.remove("is-current");
    current = cardEl;
    cardEl.classList.add("is-current");
    section.classList.add("is-focused");

    spotLink.href = p.url;
    document.getElementById("pm-spot-img").src = thumbImage(p.image);
    document.getElementById("pm-spot-meta").textContent = p.type + (p.year ? " · " + p.year : "");
    document.getElementById("pm-spot-name").textContent = p.name;
    document.getElementById("pm-spot-role").textContent = p.role || "";

    // Center within the part of the showcase that's visible on screen
    var box = section.getBoundingClientRect();
    // Below anything fixed at the top of the screen (the phone header, or the top bar)
    var covered = 0;
    Array.prototype.forEach.call(document.querySelectorAll(".side, .topnav"), function (el) {
      var pos = getComputedStyle(el).position;
      if (pos !== "fixed" && pos !== "sticky") return;
      var r0 = el.getBoundingClientRect();
      if (r0.top <= 1 && r0.bottom < window.innerHeight / 2) covered = Math.max(covered, r0.bottom);
    });
    var visTop = Math.max(box.top, covered);
    var visBottom = Math.min(box.bottom, window.innerHeight);
    var centerY = (visTop + visBottom) / 2;
    var halfH = (spot.offsetHeight || 400) / 2 + 12;
    centerY = Math.min(Math.max(centerY, box.top + halfH), box.bottom - halfH);
    spot.style.top = centerY - box.top + "px";

    // Glide from the clicked card's position to the center
    var r = cardEl.getBoundingClientRect();
    var spotW = spot.offsetWidth || 420;
    var dx = r.left + r.width / 2 - (box.left + box.width / 2);
    var dy = r.top + r.height / 2 - centerY;
    spot.classList.remove("is-open");
    spot.style.transition = "none";
    spot.style.transform =
      "translate(-50%, -50%) translate(" + dx + "px, " + dy + "px) scale(" + r.width / spotW + ")";
    spot.getBoundingClientRect();
    spot.style.transition = reduceMotion ? "none" : "";
    spot.style.transform = "";
    spot.classList.add("is-open");
    spot.setAttribute("aria-hidden", "false");
    openedAt = performance.now();
    spotLink.tabIndex = 0;
    closeBtn.tabIndex = 0;
  }

  function hideSpot(instant) {
    if (current) current.classList.remove("is-current");
    current = null;
    section.classList.remove("is-focused");
    spot.classList.remove("is-open");
    spot.setAttribute("aria-hidden", "true");
    spotLink.tabIndex = -1;
    closeBtn.tabIndex = -1;
    if (instant) spot.style.transition = "none";
  }

  /*
   * Pointer handling. Cards are picked from where they are actually drawn on screen
   * (their measured box, topmost first), rather than relying on the browser's click
   * target: with moving, overlapping 3D cards, the element under the pointer can
   * change between pressing and releasing, which made clicks miss. Pressing also
   * holds the row still, and dragging sideways moves it, with momentum on release.
   */
  var press = null;

  function rowAt(y) {
    for (var r = 0; r < rows.length; r++) {
      var box = rows[r].el.getBoundingClientRect();
      // Include the space the larger end cards grow into
      if (y >= box.top - 60 && y <= box.bottom + 60) {
        var mid = (box.top + box.bottom) / 2;
        var next = rows[r + 1] ? rows[r + 1].el.getBoundingClientRect() : null;
        if (!next || y < (box.bottom + next.top) / 2 || y < mid) return rows[r];
      }
    }
    return null;
  }

  function cardAt(x, y) {
    var all = rowsEl.querySelectorAll(".pm-card");
    var best = null;
    var bestZ = -1;
    for (var i = 0; i < all.length; i++) {
      var c = all[i];
      if (c.__hidden) continue;
      var b = c.getBoundingClientRect();
      if (x < b.left || x > b.right || y < b.top || y > b.bottom) continue;
      var z = +c.style.zIndex || 0;
      if (z >= bestZ) {
        best = c;
        bestZ = z;
      }
    }
    return best;
  }

  rowsEl.addEventListener("pointerdown", function (e) {
    if (e.button !== 0) return;
    var row = rows.length ? rowAt(e.clientY) : null;
    press = {
      x: e.clientX,
      y: e.clientY,
      lastX: e.clientX,
      lastT: e.timeStamp,
      v: 0,
      moved: false,
      row: row,
      id: e.pointerId,
      // The card is picked right when the pointer goes down, before anything moves
      card: cardAt(e.clientX, e.clientY),
    };
    if (row) {
      row.dragging = true;
      row.v = 0;
    }
  });

  rowsEl.addEventListener("pointermove", function (e) {
    if (!press || e.pointerId !== press.id) return;
    var dx = e.clientX - press.lastX;
    var dtm = Math.max(1, e.timeStamp - press.lastT);
    if (
      !press.moved &&
      Math.abs(e.clientX - press.x) > 8 &&
      Math.abs(e.clientX - press.x) > Math.abs(e.clientY - press.y)
    ) {
      press.moved = true;
      try {
        rowsEl.setPointerCapture(e.pointerId);
      } catch (err) {}
      section.classList.add("is-dragging");
    }
    if (press.moved && press.row) {
      press.row.offset += dx;
      // The other rows follow a little, so the whole wall feels connected
      rows.forEach(function (r) {
        if (r !== press.row) r.offset += dx * 0.18;
      });
      // Smoothed release speed, for the flick (also drives the lean while dragging)
      press.v = press.v * 0.6 + (dx / dtm) * 1000 * 0.4;
      press.row.v = press.v;
      hideHint();
    }
    press.lastX = e.clientX;
    press.lastT = e.timeStamp;
  });

  function endPress(e, cancelled) {
    if (!press || (e && e.pointerId !== press.id)) return;
    var p = press;
    press = null;
    section.classList.remove("is-dragging");
    if (p.row) {
      p.row.dragging = false;
      if (p.moved) {
        // Keep the flick's momentum (a fast flick travels far, to browse quickly)
        p.row.v = Math.max(-6000, Math.min(6000, p.v * 1.15));
        p.row.coasting = Math.abs(p.row.v) > p.row.base * 1.5;
      }
    }
    if (cancelled || p.moved) return;
    var c = p.card || cardAt(e.clientX, e.clientY);
    if (!c) return;
    if (c === current) {
      // Touch screens: tapping the card again never opens the site (so a double-tap
      // can't either); the visitor taps "Visit site" in the preview instead.
      // With a mouse, a second click opens it, unless it's the second half of a
      // double-click.
      if (e.pointerType !== "touch" && !tooSoon()) window.open(spotLink.href, "_blank", "noopener");
      return;
    }
    opener = c;
    showSpot(c);
  }
  rowsEl.addEventListener("pointerup", function (e) {
    endPress(e, false);
  });
  rowsEl.addEventListener("pointercancel", function (e) {
    endPress(e, true);
  });

  // Links don't navigate directly (the pointer handling above decides); the keyboard
  // still works: Enter on a focused card opens it in the center
  rowsEl.addEventListener("click", function (e) {
    var c = e.target.closest(".pm-card");
    if (!c) return;
    e.preventDefault();
    // Only real keyboard presses (Enter) use this path; some phones send clicks that
    // look like keyboard clicks after rapid taps
    if (e.detail !== 0 || performance.now() - lastKey > 400) return;
    if (c === current) {
      window.open(spotLink.href, "_blank", "noopener");
      return;
    }
    opener = c;
    showSpot(c);
    spotLink.focus();
  });

  // Trackpads: a sideways two-finger swipe (or Shift + mouse wheel) moves the row
  // under the pointer, with the same momentum and lean
  rowsEl.addEventListener(
    "wheel",
    function (e) {
      var dx = e.deltaX;
      if (!dx && e.shiftKey) dx = e.deltaY;
      if (!dx || Math.abs(dx) < Math.abs(e.deltaY) * 0.8 || !rows.length) return;
      var row = rowAt(e.clientY);
      if (!row) return;
      e.preventDefault();
      var px = e.deltaMode === 1 ? dx * 16 : e.deltaMode === 2 ? dx * metrics.width : dx;
      row.offset -= px;
      row.v = Math.max(-6000, Math.min(6000, -px * 40));
      row.coasting = true;
      hideHint();
    },
    { passive: false },
  );

  // A small hint that the rows can be dragged; it disappears after the first drag
  var hint = section.querySelector(".pm-hint");
  function hideHint() {
    if (hint && !hint.classList.contains("is-gone")) hint.classList.add("is-gone");
  }
  setTimeout(hideHint, 9000);

  // Mouse over the showcase: the rows slow down, so cards are easy to aim at
  section.addEventListener("pointerenter", function (e) {
    if (e.pointerType === "mouse") section.classList.add("is-hovering");
  });
  section.addEventListener("pointerleave", function (e) {
    if (e.pointerType === "mouse") section.classList.remove("is-hovering");
  });

  /*
   * Phones: after a tap, the browser sends a "click" a moment later to whatever is
   * under the finger at that point. The centered project has just appeared right
   * there, so that late click would open the website straight away. Clicks on the
   * centered project are ignored for a short moment after it opens.
   */
  var GHOST_MS = 600;
  function tooSoon() {
    return performance.now() - openedAt < GHOST_MS;
  }
  /*
   * Touch screens: only a deliberate, single tap on "Visit site" opens the website.
   * Taps elsewhere on the preview do nothing, and rapid repeated taps (double, triple,
   * and so on) are ignored.
   */
  var lastTouch = 0;
  var prevTouch = 0;
  var lastPointer = "mouse";
  var lastKey = -1e9;
  document.addEventListener(
    "keydown",
    function (e) {
      if (e.key === "Enter" || e.key === " ") lastKey = performance.now();
    },
    true,
  );
  document.addEventListener(
    "pointerdown",
    function (e) {
      lastPointer = e.pointerType || "mouse";
      if (e.pointerType === "touch") {
        prevTouch = lastTouch;
        lastTouch = e.timeStamp;
      }
    },
    true,
  );
  spotLink.addEventListener("click", function (e) {
    if (tooSoon()) {
      e.preventDefault();
      return;
    }
    if (lastPointer === "touch") {
      // Repeated tapping never opens the site: "Visit site" only works as a single,
      // deliberate tap (at least 0.7 seconds after the previous tap) once the preview
      // has been open for a moment
      var onButton = e.target.closest && e.target.closest(".pm-spot-cta");
      var rapid = lastTouch - prevTouch < 700;
      var settled = performance.now() - openedAt > 900;
      if (!onButton || rapid || !settled) e.preventDefault();
    }
  });
  closeBtn.addEventListener("click", function (e) {
    if (tooSoon()) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  });

  closeBtn.addEventListener("click", function () {
    hideSpot();
    if (opener) opener.focus({ preventScroll: true });
  });
  // "pointerdown" (not "click"), because iPhone Safari doesn't send clicks for taps
  // on plain, non-clickable areas of the page
  document.addEventListener("pointerdown", function (e) {
    if (current && !spot.contains(e.target) && !rowsEl.contains(e.target)) hideSpot();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && current) {
      hideSpot();
      if (opener) opener.focus({ preventScroll: true });
    }
  });

  /* ---------- Called by the projects page whenever results change ---------- */
  function update(next) {
    var nextKey = next
      .map(function (p) {
        return p.url;
      })
      .join("|");
    if (nextKey === key) return;
    key = nextKey;
    list = next.filter(function (p) {
      return p.image;
    });
    if (rowsEl.children.length && !reduceMotion) {
      // A quick fade between result sets
      section.classList.add("is-changing");
      setTimeout(function () {
        build();
        requestAnimationFrame(function () {
          section.classList.remove("is-changing");
        });
      }, 180);
    } else {
      build();
    }
  }

  return { update: update };
}
