/*
 * The homepage wall turns into the projects showcase.
 *
 * When a visitor clicks "See my projects" or the "live websites" badge (or the
 * vertical tab on large screens), the page doesn't just load the projects page:
 *
 *   1. The rest of the homepage fades away, and the tilted wall swings forward
 *      until it lies flat.
 *   2. The screenshots fly out of their columns into the three rows of the projects
 *      showcase, curving into the cylinder as they land, centered on the screen and
 *      drawn exactly as the projects page draws them (components/showcase-geometry.js).
 *   3. The projects page opens with those same rows in the same place; they start
 *      moving and glide down to make room for the heading and filters, which fade in
 *      above them (see pages/projects.js, arriveFromWall).
 *
 * Opening the link in a new tab (Ctrl/Cmd + click, middle click), "reduce motion",
 * or a wall that isn't ready or on screen: the link works as a normal link.
 */
import { projects } from "../data/projects.js";
import {
  cardWidth,
  cardGap,
  newestFirst,
  split,
  rowCount,
  rowShapes,
  placeCard,
  showcaseSpan,
  setHandoff,
} from "../components/showcase-geometry.js";

var busy = false;
var layer = null;
var dark = null;

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function wallImage(src) {
  return src.replace(/\/projects\/([^/]+)$/, "/projects/wall/$1");
}

export function initWallToProjects() {
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  var links = document.querySelectorAll('.intro-actions a[href="/projects/"], .wall-badge, .side-badge');

  Array.prototype.forEach.call(links, function (link) {
    link.addEventListener("click", function (e) {
      // Already animating (this or another homepage animation)
      if (busy || document.documentElement.classList.contains("morph")) {
        e.preventDefault();
        return;
      }
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (reduce.matches) return;
      var plane = document.getElementById("wall");
      if (!plane || !plane.classList.contains("is-ready")) return;
      // The wall has to be on screen to turn into anything
      var box = plane.parentElement.getBoundingClientRect();
      if (box.bottom < 80 || box.top > window.innerHeight - 80) return;
      var plan = planRows();
      if (!plan) return;
      e.preventDefault();
      try {
        play(plan, link.href);
      } catch (err) {
        window.location.href = link.href;
      }
    });
  });

  // The homepage already played its own animation, so the browser's usual page
  // change is skipped for this one (the projects page picks up seamlessly)
  window.addEventListener("pageswap", function (e) {
    if (busy && e.viewTransition) e.viewTransition.skipTransition();
  });

  // Coming back with the Back button can restore the page exactly as it was left,
  // mid-animation; put the homepage back to normal
  window.addEventListener("pageshow", function (e) {
    if (e.persisted) reset();
  });
}

/* ---------- The rows the projects page will show, placed exactly as it draws them ---------- */
function planRows() {
  var list = projects
    .filter(function (p) {
      return p.image;
    })
    .sort(newestFirst);
  var span = showcaseSpan();
  var count = rowCount(list.length, span.width);
  if (!count) return null;
  var shapes = rowShapes(count);
  var cardW = cardWidth();
  var step = cardW + cardGap();
  var rows = split(list, count).map(function (group, r) {
    var n = group.length * 2; // each project and its copy, as on the projects page
    var cards = [];
    for (var i = 0; i < n; i++) {
      var at = placeCard(shapes[r], i, n, 0, span.width, cardW, step);
      // Only the cards on screen (and just beyond the edges) are needed
      if (at && Math.abs(at.d) < 1.3) cards.push({ p: group[i % group.length], at: at });
    }
    return { shape: shapes[r], cards: cards };
  });
  return {
    left: span.left,
    width: span.width,
    top: 0, // set once the rows are built (centered on screen)
    count: count,
    cardW: cardW,
    rows: rows,
  };
}

/* ---------- The animation ---------- */
function play(plan, href) {
  busy = true;
  var root = document.documentElement;
  prefetch(href);
  // Start loading the screenshots the rows need while the wall swings forward
  plan.rows.forEach(function (row) {
    row.cards.forEach(function (c) {
      new Image().src = wallImage(c.p.image);
    });
  });

  // 1. The screen goes dark around the wall; the wall comes forward and lies flat
  dark = document.createElement("div");
  dark.className = "w2p-dark";
  dark.setAttribute("aria-hidden", "true");
  document.body.appendChild(dark);
  void dark.offsetWidth; // start from transparent, so it fades in
  root.classList.add("w2p");
  setTimeout(function () {
    root.classList.add("w2p-open");
  }, 150);

  // 2. The screenshots fly into the rows
  setTimeout(function () {
    try {
      fly(plan, href);
    } catch (err) {
      go(plan, href);
    }
  }, 380);
}

function fly(plan, href) {
  var root = document.documentElement;
  var plane = document.getElementById("wall");
  var vw = window.innerWidth;
  var vh = window.innerHeight;

  // The screenshots currently on screen, now that the wall lies flat
  var sources = [];
  Array.prototype.forEach.call(plane.querySelectorAll(".wall-item"), function (item) {
    var r = item.getBoundingClientRect();
    if (r.width < 20 || r.right < plan.left || r.left > vw || r.bottom < 0 || r.top > vh) return;
    var img = item.querySelector("img");
    sources.push({ x: r.left, y: r.top, w: r.width, h: r.height, src: img ? img.currentSrc || img.src : "" });
  });

  // The showcase, built from the projects page's own markup and styles
  layer = document.createElement("div");
  layer.className = "w2p-layer";
  layer.setAttribute("aria-hidden", "true");
  layer.style.left = plan.left + "px";
  layer.style.visibility = "hidden";
  layer.innerHTML =
    '<div class="pm pm-built pm-rows-' +
    plan.count +
    ' w2p-pm" style="width:' +
    plan.width +
    'px"><div class="pm-rows">' +
    plan.rows
      .map(function (row) {
        return (
          '<div class="pm-row pm-' +
          row.shape +
          '"><div class="pm-track">' +
          row.cards
            .map(function (c) {
              return (
                '<div class="pm-card"><span class="pm-shot"><img src="' +
                esc(wallImage(c.p.image)) +
                '" alt="" width="360" height="225"></span><span class="pm-cap"><b>' +
                esc(c.p.name) +
                "</b><span>" +
                esc(c.p.type) +
                "</span></span></div>"
              );
            })
            .join("") +
          "</div></div>"
        );
      })
      .join("") +
    "</div></div>";
  document.body.appendChild(layer);

  // Center the cylinder in the part of the screen below the top bar (or the phone header)
  var pmEl = layer.querySelector(".w2p-pm");
  var rowsEl = layer.querySelector(".pm-rows");
  var covered = 0;
  Array.prototype.forEach.call(document.querySelectorAll(".side, .topnav"), function (el) {
    var pos = getComputedStyle(el).position;
    var r0 = el.getBoundingClientRect();
    if ((pos === "fixed" || pos === "sticky") && r0.top <= 1 && r0.bottom < vh / 2)
      covered = Math.max(covered, r0.bottom);
  });
  plan.top = Math.round(Math.max(covered, covered + (vh - covered - rowsEl.offsetHeight) / 2));
  pmEl.style.top = plan.top + "px";

  // Where each card ends up, and where it starts
  var cards = [];
  var rowEls = layer.querySelectorAll(".pm-row");
  plan.rows.forEach(function (row, r) {
    var rowBox = rowEls[r].getBoundingClientRect();
    var els = rowEls[r].querySelectorAll(".pm-card");
    row.cards.forEach(function (c, i) {
      var el = els[i];
      var origin = getComputedStyle(el).transformOrigin.split(" ");
      var shotH = (plan.cardW * 10) / 16;
      cards.push({
        el: el,
        cap: el.querySelector(".pm-cap"),
        shot: el.querySelector(".pm-shot"),
        at: c.at,
        ox: parseFloat(origin[0]) || 0,
        oy: parseFloat(origin[1]) || 0,
        rowX: rowBox.left,
        rowY: rowBox.top,
        cx: rowBox.left + c.at.tx + plan.cardW / 2,
        cy: rowBox.top + shotH / 2,
      });
    });
  });

  // Each on-screen screenshot flies to the nearest card (closest to the middle first);
  // cards without one grow in where they land, and leftover screenshots fade away
  var order = cards.slice().sort(function (a, b) {
    return Math.abs(a.at.d) - Math.abs(b.at.d);
  });
  var free = sources.slice();
  order.forEach(function (c, rank) {
    c.delay = Math.min(rank * 10, 160);
    if (Math.abs(c.at.d) > 1.1 || !free.length) return;
    var best = 0;
    var bestD = Infinity;
    free.forEach(function (s, k) {
      var dx = s.x + s.w / 2 - c.cx;
      var dy = s.y + s.h / 2 - c.cy;
      var dist = dx * dx + dy * dy;
      if (dist < bestD) {
        bestD = dist;
        best = k;
      }
    });
    c.from = free.splice(best, 1)[0];
  });

  cards.forEach(function (c) {
    var s0;
    if (c.from) {
      // Start exactly on top of the screenshot: same place, same size, lying flat
      s0 = c.from.w / plan.cardW;
      c.start = {
        x: c.from.x - c.rowX - c.ox * (1 - s0),
        y: c.from.y - c.rowY - c.oy * (1 - s0),
        turn: 0,
        scale: s0,
      };
      if (c.from.src) {
        var img = document.createElement("img");
        img.className = "w2p-from";
        img.alt = "";
        img.src = c.from.src;
        c.shot.appendChild(img);
        c.fromImg = img;
      }
    } else {
      c.start = { x: c.at.tx, y: 24, turn: c.at.turn, scale: c.at.scale * 0.7 };
    }
    if (c.at.z != null) c.el.style.zIndex = c.at.z;
    draw(c, 0);
  });

  // Leftover screenshots fade away where they are
  free.forEach(function (s) {
    var ghost = document.createElement("div");
    ghost.className = "w2p-ghost";
    ghost.style.cssText =
      "left:" + (s.x - plan.left) + "px;top:" + s.y + "px;width:" + s.w + "px;height:" + s.h + "px";
    ghost.innerHTML = '<img src="' + esc(s.src) + '" alt="">';
    layer.appendChild(ghost);
    if (ghost.animate) {
      ghost.animate(
        [
          { opacity: 1, transform: "none" },
          { opacity: 0, transform: "scale(0.9)" },
        ],
        { duration: 420, easing: "ease-out", fill: "forwards" },
      );
    } else {
      ghost.style.opacity = "0";
    }
  });

  // Swap the wall for the flying cards in the same frame
  layer.style.visibility = "";
  root.classList.add("w2p-fly");

  var DURATION = 650;
  var startT = performance.now();
  var lastDelay = 0;
  cards.forEach(function (c) {
    lastDelay = Math.max(lastDelay, c.delay);
  });

  function tick(now) {
    var t = now - startT;
    cards.forEach(function (c) {
      draw(c, Math.max(0, Math.min(1, (t - c.delay) / DURATION)));
    });
    if (t < DURATION + lastDelay) requestAnimationFrame(tick);
    else go(plan, href);
  }
  requestAnimationFrame(tick);
}

function ease(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
function mix(a, b, t) {
  return a + (b - a) * t;
}
function ramp(t, a, b) {
  return Math.max(0, Math.min(1, (t - a) / (b - a)));
}

function draw(c, t) {
  var e = ease(t);
  var s = c.start;
  var x = mix(s.x, c.at.tx, e);
  var y = mix(s.y, 0, e);
  var turn = mix(s.turn, c.at.turn, e);
  var scale = mix(s.scale, c.at.scale, e);
  c.el.style.transform =
    "translate3d(" +
    x.toFixed(2) +
    "px, " +
    y.toFixed(2) +
    "px, 0) rotateY(" +
    turn.toFixed(2) +
    "deg) scale(" +
    scale.toFixed(4) +
    ")";
  if (c.from) {
    // The wall's screenshot turns into this card's screenshot on the way
    if (c.fromImg) c.fromImg.style.opacity = (1 - ramp(t, 0.3, 0.8)).toFixed(3);
  } else {
    c.el.style.opacity = ramp(t, 0.25, 0.85).toFixed(3);
  }
  c.cap.style.opacity = ramp(t, 0.6, 1).toFixed(3);
}

/* ---------- 3. Open the projects page ---------- */
function go(plan, href) {
  setHandoff({ top: plan.top });
  window.location.href = href;
}

// Fetch the projects page and its script while the animation plays, so it opens
// right away when the animation ends
function prefetch(href) {
  if (!window.fetch) return;
  fetch(href, { credentials: "same-origin" })
    .then(function (res) {
      return res.text();
    })
    .then(function (html) {
      var re = /<script type="module" src="([^"]+)"/g;
      var m;
      while ((m = re.exec(html))) {
        var link = document.createElement("link");
        link.rel = "modulepreload";
        link.href = m[1];
        document.head.appendChild(link);
      }
    })
    .catch(function () {});
}

function reset() {
  busy = false;
  [layer, dark].forEach(function (el) {
    if (el && el.parentNode) el.parentNode.removeChild(el);
  });
  layer = null;
  dark = null;
  document.documentElement.classList.remove("w2p", "w2p-open", "w2p-fly");
}
