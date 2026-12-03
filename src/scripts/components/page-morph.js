/*
 * Page morphs: the shared parts of the homepage animations that turn a homepage
 * section into the page it links to (see home/page-morphs.js for the About, Case
 * Studies, and Skills animations, and home/wall-to-projects.js for Projects).
 *
 * Homepage side: a dark backdrop, a layer above it for the moving pieces, copies
 * of homepage elements lifted into that layer, the next page's own markup (fetched
 * while the animation plays) placed in the layer, and the hand-off to the next page.
 *
 * Next page side (arriveFromHome): the page opens looking exactly like the end of
 * the animation, then the dark fades away and the rest of the page fades in.
 */

var KEY = "page-morph";
var EASE = "cubic-bezier(0.65, 0, 0.35, 1)";

export var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// A plain left click with motion allowed (Ctrl/Cmd + click still opens a new tab)
export function isPlainClick(e) {
  return !(e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);
}

export function onScreen(el, margin) {
  var r = el.getBoundingClientRect();
  var m = margin || 0;
  return r.width > 0 && r.bottom > m && r.top < window.innerHeight - m;
}

/* ---------- The next page's markup, fetched while the animation plays ---------- */
export function fetchPage(href, timeoutMs) {
  return new Promise(function (resolve) {
    if (!window.fetch || !window.DOMParser) return resolve(null);
    var done = false;
    var timer = setTimeout(function () {
      done = true;
      resolve(null);
    }, timeoutMs || 1500);
    fetch(href.split("#")[0], { credentials: "same-origin" })
      .then(function (res) {
        return res.ok ? res.text() : null;
      })
      .then(function (html) {
        if (done) return;
        clearTimeout(timer);
        if (!html) return resolve(null);
        // Start loading the next page's scripts now, so it opens right away
        var re = /<script type="module" src="([^"]+)"/g;
        var m;
        while ((m = re.exec(html))) {
          var link = document.createElement("link");
          link.rel = "modulepreload";
          link.href = m[1];
          document.head.appendChild(link);
        }
        resolve(new DOMParser().parseFromString(html, "text/html"));
      })
      .catch(function () {
        if (!done) resolve(null);
      });
  });
}

/* ---------- The stage: dark backdrop + a layer for the moving pieces ---------- */
var stage = null;

export function openStage(kind) {
  closeStage();
  var root = document.documentElement;
  var dark = document.createElement("div");
  dark.className = "w2p-dark";
  dark.setAttribute("aria-hidden", "true");
  var layer = document.createElement("div");
  layer.className = "morph-layer";
  layer.setAttribute("aria-hidden", "true");
  document.body.appendChild(dark);
  document.body.appendChild(layer);
  void dark.offsetWidth; // start from transparent, so it fades in
  root.classList.add("morph", "morph-" + kind);
  stage = { kind: kind, dark: dark, layer: layer, hidden: [], busy: true };
  return stage;
}

export function closeStage() {
  if (!stage) return;
  [stage.dark, stage.layer].forEach(function (el) {
    if (el.parentNode) el.parentNode.removeChild(el);
  });
  stage.hidden.forEach(function (el) {
    el.style.visibility = "";
  });
  document.documentElement.classList.remove("morph", "morph-" + stage.kind);
  stage = null;
}

export function isBusy() {
  return !!(stage && stage.busy);
}

/*
 * A copy of a homepage element, lifted into the layer at exactly the same place.
 * Its ancestors are copied too (as display: contents, so they add no boxes), which
 * keeps every style that depends on where the element sits.
 */
export function lift(el, hideOriginal) {
  var r = el.getBoundingClientRect();
  var copy = el.cloneNode(true);
  var top = copy;
  for (var a = el.parentElement; a && a !== document.body; a = a.parentElement) {
    var shell = a.cloneNode(false);
    shell.style.display = "contents";
    shell.appendChild(top);
    top = shell;
  }
  place(copy, r);
  stage.layer.appendChild(top);
  if (hideOriginal !== false) {
    el.style.visibility = "hidden";
    stage.hidden.push(el);
  }
  return { el: copy, box: box(r) };
}

// An element from the next page's markup, added to the layer
export function adopt(el) {
  var copy = document.importNode(el, true);
  stage.layer.appendChild(copy);
  return copy;
}

export function place(el, r) {
  el.style.position = "absolute";
  el.style.left = r.left + "px";
  el.style.top = r.top + "px";
  el.style.width = r.width + "px";
  el.style.height = r.height + "px";
  el.style.margin = "0";
  el.style.boxSizing = "border-box";
  el.style.transformOrigin = "0 0";
}

export function box(r) {
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}

// The transform that draws an element sitting at box "at" over box "over"
// (same top-left corner, same width)
function over(at, target) {
  return (
    "translate(" +
    (target.x - at.x).toFixed(1) +
    "px, " +
    (target.y - at.y).toFixed(1) +
    "px) scale(" +
    (target.w / at.w).toFixed(4) +
    ")"
  );
}

/*
 * Moves an element from one box to another. "fade" is "out" (fades away on the way),
 * "in" (fades in on the way), or nothing (stays solid).
 */
export function fly(el, from, to, opts) {
  var o = opts || {};
  el.style.transformOrigin = "0 0";
  var at = o.at === "to" ? to : from; // where the element actually sits
  var a = at === from ? "none" : over(at, from);
  var b = at === to ? "none" : over(at, to);
  var frames;
  // When the fade starts and ends (share of the trip)
  var f0 = o.fadeFrom != null ? o.fadeFrom : 0.3;
  var f1 = o.fadeTo != null ? o.fadeTo : 0.75;
  if (o.fade === "out") {
    frames = [
      { offset: 0, transform: a, opacity: 1 },
      { offset: f0, opacity: 1 },
      { offset: f1, opacity: 0 },
      { offset: 1, transform: b, opacity: 0 },
    ];
  } else if (o.fade === "in") {
    frames = [
      { offset: 0, transform: a, opacity: 0 },
      { offset: f0, opacity: 0 },
      { offset: f1, opacity: 1 },
      { offset: 1, transform: b, opacity: 1 },
    ];
  } else {
    frames = [{ transform: a }, { transform: b }];
  }
  return el.animate(frames, {
    duration: o.duration || 650,
    delay: o.delay || 0,
    easing: o.easing || EASE,
    fill: "both",
  });
}

export function fade(el, from, to, opts) {
  var o = opts || {};
  return el.animate([{ opacity: from }, { opacity: to }], {
    duration: o.duration || 400,
    delay: o.delay || 0,
    easing: "ease",
    fill: "both",
  });
}

export function wait(ms) {
  return new Promise(function (r) {
    setTimeout(r, ms);
  });
}

/* ---------- Hand-off to the next page ---------- */
export function go(href, data) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(Object.assign({ t: Date.now() }, data)));
  } catch (e) {}
  window.location.href = href;
}

export function initStageEvents() {
  // The homepage already played its own animation, so the browser's usual page
  // change is skipped (the next page picks up seamlessly)
  window.addEventListener("pageswap", function (e) {
    if (stage && e.viewTransition) e.viewTransition.skipTransition();
  });
  // Back button: the homepage may come back exactly as it was left; tidy up
  window.addEventListener("pageshow", function (e) {
    if (e.persisted) closeStage();
  });
}

/*
 * Next page: call at the top of the page's script (the script is render-blocking,
 * so this runs before the page first appears). Returns the hand-off, or null.
 * "keep" is the element that was already on screen at the end of the animation:
 * it stays (gliding from where the homepage drew it), and everything else fades in
 * around it. Without "keep", the whole page fades in over the background.
 */
export function arriveFromHome(kind, getKeep) {
  var h = null;
  try {
    h = JSON.parse(sessionStorage.getItem(KEY) || "null");
    sessionStorage.removeItem(KEY);
  } catch (e) {}
  if (!h || h.kind !== kind || Date.now() - h.t > 8000 || reduceMotion.matches || window.top !== window) {
    return null;
  }
  var root = document.documentElement;
  root.classList.add("morph-arrive");
  var keep = getKeep ? getKeep(h) : null;

  // The same dark backdrop, behind the page background and content
  var dark = document.createElement("div");
  dark.className = "w2p-dark is-under";
  dark.style.opacity = "1";
  dark.setAttribute("aria-hidden", "true");
  document.body.appendChild(dark);

  // The background starts lit up, as it was on the dark screen
  var bg = document.querySelector(".page-bg");
  if (bg) bg.classList.add("is-lit");

  // Everything except "keep" (and the background) is hidden for now
  var main = document.querySelector("main");
  var parts = [];
  if (keep) {
    for (var el = keep; el && el.parentElement && el !== main; el = el.parentElement) {
      Array.prototype.forEach.call(el.parentElement.children, function (sib) {
        if (sib !== el) parts.push(sib);
      });
    }
  } else if (main) {
    parts = Array.prototype.slice.call(main.children);
  }
  parts = parts.filter(function (p) {
    return !p.classList.contains("page-bg") && p.tagName !== "SCRIPT";
  });
  Array.prototype.push.apply(parts, document.querySelectorAll(".side, .site-footer"));
  parts.forEach(function (p) {
    p.style.opacity = "0";
  });

  // "keep" is held where the homepage drew it
  var dy = keep && typeof h.top === "number" ? h.top - keep.getBoundingClientRect().top : 0;
  if (Math.abs(dy) > 1) keep.style.transform = "translateY(" + dy + "px)";

  // Everything starts moving on the page's first frame (not while it is loading):
  // the dark fades away, the background settles, "keep" glides into place, and the
  // rest of the page fades in around it
  requestAnimationFrame(function () {
    requestAnimationFrame(function () {
      dark.style.opacity = "";
      dark.classList.add("is-leaving");
      if (bg) bg.classList.remove("is-lit");
      parts.forEach(reveal);
      if (Math.abs(dy) > 1) {
        keep.style.transform = "";
        if (keep.animate) {
          keep.animate([{ transform: "translateY(" + dy + "px)" }, { transform: "none" }], {
            duration: 700,
            easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
          });
        }
      }
      setTimeout(function () {
        root.classList.remove("morph-arrive");
        if (dark.parentNode) dark.parentNode.removeChild(dark);
      }, 1200);
    });
  });

  function reveal(p) {
    p.style.opacity = "";
    if (!p.animate) return;
    var still = p.classList.contains("side") || p.classList.contains("topnav");
    p.animate(
      still
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [
            { opacity: 0, transform: "translateY(14px)" },
            { opacity: 1, transform: "none" },
          ],
      {
        duration: 520,
        delay: still ? 150 : 260,
        easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
        fill: "backwards",
      },
    );
  }
  return h;
}
