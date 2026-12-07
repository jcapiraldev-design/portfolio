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
 *   - Filtering: the cards on screen fly into the new rows (the same movement as the
 *     homepage wall turning into this showcase). A project still in the results
 *     flies to its new place, other cards turn into the nearest new project on the
 *     way, and cards left over fade where they were.
 *
 * Returns { update(list) }, which pages/projects.js calls whenever the results change.
 */

import {
  SPEEDS,
  cardWidth,
  cardGap as gap,
  split,
  rowCount,
  rowShapes,
  placeCard,
  showcaseSpan,
} from "../components/showcase-geometry.js";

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

function easeInOut(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
function mix(a, b, t) {
  return a + (b - a) * t;
}
function ramp(t, a, b) {
  return Math.max(0, Math.min(1, (t - a) / (b - a)));
}
function wait(ms) {
  return new Promise(function (r) {
    setTimeout(r, ms);
  });
}

export function initProjectsMarquee() {
  var section = document.getElementById("pm");
  var rowsEl = document.getElementById("pm-rows");
  var spot = document.getElementById("pm-spot");
  var spotLink = document.getElementById("pm-spot-link");
  var closeBtn = document.getElementById("pm-spot-close");
  if (!section || !rowsEl || !spot || !spotLink) return { update: function () {} };
  // The centered card is fixed to the screen, so it lives outside the showcase
  // (whose faded edges would otherwise clip it)
  document.body.appendChild(spot);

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
  var morph = null; // the filter animation in progress (see morphTo)

  /* ---------- Full width beside the sidebar (the whole screen on phones) ---------- */
  function fullWidth() {
    section.style.marginLeft = "";
    section.style.width = "";
    var box = section.getBoundingClientRect();
    var span = showcaseSpan();
    section.style.marginLeft = span.left - box.left + "px";
    section.style.width = span.width + "px";
    metrics.width = span.width;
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

  /* ---------- Build the layout for the current list ---------- */
  function build() {
    hideSpot(true);
    fullWidth();
    metrics.cardW = cardWidth();
    metrics.gap = gap();
    var n = list.length;
    section.hidden = n === 0;
    section.classList.remove("pm-static", "pm-flat", "pm-rows-1", "pm-rows-2", "pm-rows-3");
    rows = [];
    if (!n) {
      rowsEl.innerHTML = "";
      return;
    }

    // Enough cards for each row to fill the screen and loop without a gap
    var count = rowCount(n, metrics.width);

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
    var shapes = rowShapes(count);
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
    if (morph) {
      // The filter animation is moving the cards; the rows pick up when it ends
      last = 0;
      requestAnimationFrame(frame);
      return;
    }
    var dt = last ? Math.min((t - last) / 1000, 0.05) : 0;
    last = t;
    var focused = section.classList.contains("is-focused");
    var hovering = section.classList.contains("is-hovering");
    var width = metrics.width;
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
        var at = placeCard(row.shape, i, count, row.offset, width, cardW, step);
        var el = cards[i];
        if (!at) {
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
        var tx = at.tx;
        if (row.shape === "inside") {
          // Inside of a cylinder (see components/showcase-geometry.js)
          el.style.transform =
            "translate3d(" +
            tx.toFixed(2) +
            "px, 0, 0) rotateY(" +
            at.turn.toFixed(2) +
            "deg) scale(" +
            at.scale.toFixed(4) +
            ")" +
            leanCss +
            press0;
          if (el.__z !== at.z) {
            el.style.zIndex = at.z;
            el.__z = at.z;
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

    // Center on the part of <main> that's on screen (beside the sidebar, and below
    // the fixed header on phones)
    var vh = window.innerHeight;
    var covered = 0;
    Array.prototype.forEach.call(document.querySelectorAll(".side, .topnav"), function (el) {
      var pos = getComputedStyle(el).position;
      if (pos !== "fixed" && pos !== "sticky") return;
      var r0 = el.getBoundingClientRect();
      if (r0.top <= 1 && r0.bottom < vh / 2) covered = Math.max(covered, r0.bottom);
    });
    var main = (section.closest && section.closest("main")) || document.querySelector("main") || section;
    var mb = main.getBoundingClientRect();
    var centerX = mb.left + mb.width / 2;
    var visTop = Math.max(mb.top, covered);
    var visBottom = Math.min(mb.bottom, vh);
    var centerY = (visTop + visBottom) / 2;
    var halfH = (spot.offsetHeight || 400) / 2;
    if (centerY - halfH < covered + 12) centerY = Math.min(covered + 12 + halfH, vh - halfH);
    spot.style.left = centerX + "px";
    spot.style.top = centerY + "px";

    // Glide from the clicked card's position to the center
    var r = cardEl.getBoundingClientRect();
    var spotW = spot.offsetWidth || 420;
    var dx = r.left + r.width / 2 - centerX;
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
  // Scrolled away from the showcase: the centered card closes
  window.addEventListener(
    "scroll",
    function () {
      if (!current) return;
      var b = section.getBoundingClientRect();
      if (b.bottom < 0 || b.top > window.innerHeight) hideSpot();
    },
    { passive: true },
  );
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && current) {
      hideSpot();
      if (opener) opener.focus({ preventScroll: true });
    }
  });

  /* ---------- Filtering: the cards fly into the new rows ---------- */

  // Moving rows before and after, on screen, with motion allowed
  function canMorph() {
    if (reduceMotion || !visible || !rows.length || !list.length) return false;
    if (rowCount(list.length, metrics.width) === 0) return false;
    var b = section.getBoundingClientRect();
    return b.bottom > 0 && b.top < window.innerHeight;
  }

  function morphTo() {
    endMorph();
    var secBox = section.getBoundingClientRect();
    var oldH = section.offsetHeight;
    var width = metrics.width;
    var cardW = metrics.cardW;
    var step = cardW + (metrics.gap || 40);
    var shotH = (cardW * 10) / 16;

    // 1. The cards on screen now, exactly as they are drawn
    var sources = [];
    var oldRows = [];
    rows.forEach(function (row) {
      var rb = row.el.getBoundingClientRect();
      var count = row.cards.length;
      for (var i = 0; i < count; i++) {
        var el = row.cards[i];
        if (el.__hidden) continue;
        var at = placeCard(row.shape, i, count, row.offset, width, cardW, step);
        if (!at || Math.abs(at.d) > 1.15) continue;
        var img = el.querySelector(".pm-shot img");
        sources.push({
          el: el,
          url: el.getAttribute("href"),
          src: img ? img.currentSrc || img.src || "" : "",
          cap: el.querySelector(".pm-cap"),
          at: at,
          rowX: rb.left,
          rowY: rb.top,
          cx: rb.left + at.tx + cardW / 2,
          cy: rb.top + shotH / 2,
        });
      }
      oldRows.push({
        el: row.el,
        top: rb.top - secBox.top,
        left: rb.left - secBox.left,
        w: rb.width,
        h: rb.height,
      });
    });

    // 2. The new rows (held still while the cards fly in)
    var m = { cards: [], ghosts: null, raf: 0 };
    morph = m;
    section.classList.add("is-morphing");
    section.style.minHeight = oldH + "px"; // no jump below until the cards land
    build();
    width = metrics.width;
    cardW = metrics.cardW;
    step = cardW + (metrics.gap || 40);
    shotH = (cardW * 10) / 16;
    var targets = m.cards;
    rows.forEach(function (row) {
      var rb = row.el.getBoundingClientRect();
      var count = row.cards.length;
      for (var i = 0; i < count; i++) {
        var el = row.cards[i];
        var at = placeCard(row.shape, i, count, 0, width, cardW, step);
        if (!at) {
          el.style.display = "none";
          el.__hidden = true;
          continue;
        }
        var img = el.querySelector("img[data-src]");
        if (img && !el.__loaded) img.src = img.getAttribute("data-src");
        el.__loaded = true;
        el.__x = at.tx;
        el.style.transition = "none";
        if (at.z != null) {
          el.style.zIndex = at.z;
          el.__z = at.z;
        }
        targets.push({
          el: el,
          url: el.getAttribute("href"),
          img: img,
          shot: el.querySelector(".pm-shot"),
          cap: el.querySelector(".pm-cap"),
          at: at,
          rowX: rb.left,
          rowY: rb.top,
          cx: rb.left + at.tx + cardW / 2,
          cy: rb.top + shotH / 2,
        });
      }
    });

    // 3. Who flies where: closest to the middle first. A project that stays flies
    //    from where it was; other cards take the nearest card on screen
    var order = targets.slice().sort(function (a, b) {
      return Math.abs(a.at.d) - Math.abs(b.at.d);
    });
    var free = sources.slice();
    function nearest(c, sameOnly) {
      var best = -1;
      var bestD = Infinity;
      free.forEach(function (s, k) {
        if (sameOnly && s.url !== c.url) return;
        var dx = s.cx - c.cx;
        var dy = s.cy - c.cy;
        var dist = dx * dx + dy * dy;
        if (dist < bestD) {
          bestD = dist;
          best = k;
        }
      });
      return best < 0 ? null : free.splice(best, 1)[0];
    }
    order.forEach(function (c, rank) {
      c.delay = Math.min(rank * 10, 160);
      c.from = nearest(c, true);
      if (c.from) c.same = true;
    });
    order.forEach(function (c) {
      if (c.from || Math.abs(c.at.d) > 1.1 || !free.length) return;
      c.from = nearest(c, false);
    });

    targets.forEach(function (c) {
      if (c.from) {
        // Start exactly where the old card is drawn: same place, size, and turn
        c.start = {
          x: c.from.rowX + c.from.at.tx - c.rowX,
          y: c.from.rowY - c.rowY,
          turn: c.from.at.turn,
          scale: c.from.at.scale,
        };
        if (!c.same) {
          // The old card's screenshot and caption turn into this project's on the way
          if (c.from.src) {
            var fi = document.createElement("img");
            fi.className = "pm-from";
            fi.alt = "";
            fi.src = c.from.src;
            c.shot.appendChild(fi);
            c.fromImg = fi;
          }
          if (c.from.cap) {
            var fc = c.from.cap.cloneNode(true);
            fc.classList.add("pm-from-cap");
            fc.style.top = c.cap.offsetTop + "px";
            c.el.appendChild(fc);
            c.fromCap = fc;
          }
        }
      } else {
        // Nothing to come from: grows in where it lands
        c.start = { x: c.at.tx, y: 24, turn: c.at.turn, scale: c.at.scale * 0.7 };
      }
      drawMorph(c, 0);
    });

    // 4. Cards left over fade away where they were
    var leftover = free.map(function (s) {
      return s.el;
    });
    if (leftover.length) {
      var wrap = document.createElement("div");
      wrap.className = "pm-ghosts";
      wrap.setAttribute("aria-hidden", "true");
      oldRows.forEach(function (r) {
        Array.prototype.forEach.call(r.el.querySelectorAll(".pm-card"), function (el) {
          if (leftover.indexOf(el) < 0) el.parentNode.removeChild(el);
        });
        if (!r.el.querySelector(".pm-card")) return;
        r.el.style.position = "absolute";
        r.el.style.left = r.left + "px";
        r.el.style.top = r.top + "px";
        r.el.style.width = r.w + "px";
        r.el.style.height = r.h + "px";
        r.el.style.margin = "0";
        wrap.appendChild(r.el);
      });
      section.insertBefore(wrap, section.firstChild);
      m.ghosts = wrap;
      leftover.forEach(function (el) {
        el.style.transition = "none";
        if (el.animate) {
          el.animate(
            [
              { opacity: 1, transform: el.style.transform },
              { opacity: 0, transform: el.style.transform + " scale(0.9)" },
            ],
            { duration: 420, easing: "ease-out", fill: "forwards" },
          );
        } else {
          el.style.opacity = "0";
        }
      });
    }

    // 5. Fly (once the new screenshots near the middle are ready, briefly)
    var DURATION = 650;
    var lastDelay = 0;
    targets.forEach(function (c) {
      lastDelay = Math.max(lastDelay, c.delay);
    });
    var ready = targets
      .filter(function (c) {
        return c.img && Math.abs(c.at.d) < 1.1 && c.img.decode;
      })
      .map(function (c) {
        return c.img.decode().catch(function () {});
      });
    Promise.race([Promise.all(ready), wait(260)]).then(function () {
      if (morph !== m) return;
      var startT = performance.now();
      function tick(now) {
        if (morph !== m) return;
        var t = now - startT;
        targets.forEach(function (c) {
          drawMorph(c, Math.max(0, Math.min(1, (t - c.delay) / DURATION)));
        });
        if (t < DURATION + lastDelay) m.raf = requestAnimationFrame(tick);
        else endMorph();
      }
      m.raf = requestAnimationFrame(tick);
    });
  }

  function drawMorph(c, t) {
    var e = easeInOut(t);
    var s = c.start;
    var x = mix(s.x, c.at.tx, e);
    var y = mix(s.y, 0, e);
    c.el.style.transform =
      "translate3d(" +
      x.toFixed(2) +
      "px, " +
      y.toFixed(2) +
      "px, 0) rotateY(" +
      mix(s.turn, c.at.turn, e).toFixed(2) +
      "deg) scale(" +
      mix(s.scale, c.at.scale, e).toFixed(4) +
      ")";
    if (c.from) {
      if (c.fromImg) c.fromImg.style.opacity = (1 - ramp(t, 0.3, 0.8)).toFixed(3);
      if (c.fromCap) {
        c.fromCap.style.opacity = (1 - ramp(t, 0, 0.45)).toFixed(3);
        c.cap.style.opacity = ramp(t, 0.4, 1).toFixed(3);
      }
    } else {
      c.el.style.opacity = ramp(t, 0.25, 0.85).toFixed(3);
      c.cap.style.opacity = ramp(t, 0.6, 1).toFixed(3);
    }
  }

  // Ends the filter animation (also when the filter changes again mid-flight)
  function endMorph() {
    var m = morph;
    if (!m) return;
    morph = null;
    cancelAnimationFrame(m.raf);
    m.cards.forEach(function (c) {
      if (c.fromImg && c.fromImg.parentNode) c.fromImg.parentNode.removeChild(c.fromImg);
      if (c.fromCap && c.fromCap.parentNode) c.fromCap.parentNode.removeChild(c.fromCap);
      c.el.style.opacity = "";
      c.el.style.transition = "";
      c.cap.style.opacity = "";
    });
    if (m.ghosts && m.ghosts.parentNode) m.ghosts.parentNode.removeChild(m.ghosts);
    section.classList.remove("is-morphing");
    // The showcase eases to its new height (fewer rows, for example)
    var oldH = section.offsetHeight;
    section.style.minHeight = "";
    var newH = section.offsetHeight;
    if (Math.abs(newH - oldH) > 2 && section.animate) {
      section.animate([{ height: oldH + "px" }, { height: newH + "px" }], {
        duration: 350,
        easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
      });
    }
  }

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
    if (rowsEl.children.length && canMorph()) {
      morphTo();
    } else if (rowsEl.children.length && !reduceMotion) {
      endMorph();
      // A quick fade between result sets (to or from a few still cards)
      section.classList.add("is-changing");
      setTimeout(function () {
        build();
        requestAnimationFrame(function () {
          section.classList.remove("is-changing");
        });
      }, 180);
    } else {
      endMorph();
      build();
    }
  }

  return { update: update };
}
