/*
 * Shared geometry for the projects showcase rows. Used by the projects page
 * (pages/projects-marquee.js) and by the homepage wall when it turns into the
 * showcase (home/wall-to-projects.js), so both draw every card in exactly the
 * same place.
 */

export var SPEEDS = [26, 22, 24];

export function isPhone() {
  return window.matchMedia("(max-width: 600px)").matches;
}

export function cardWidth() {
  return isPhone() ? 150 : 220;
}

export function cardGap() {
  return isPhone() ? 24 : 40;
}

// Newest first, then by name (the projects page's default order)
export function newestFirst(a, b) {
  var ya = Number(a.year) || 0,
    yb = Number(b.year) || 0;
  return yb - ya || a.name.localeCompare(b.name);
}

// Deals the projects into rows: 1st to row 1, 2nd to row 2, 3rd to row 3, and so on
export function split(items, count) {
  var out = [];
  for (var r = 0; r < count; r++) out.push([]);
  items.forEach(function (p, i) {
    out[i % count].push(p);
  });
  return out;
}

// How many moving rows fit the number of projects (0 = too few for a moving row)
export function rowCount(n, width) {
  var perRow = Math.ceil(width / (cardWidth() + cardGap())) + 1;
  return n >= perRow * 3 ? 3 : n >= perRow * 2 ? 2 : n >= perRow ? 1 : 0;
}

export function rowShapes(count) {
  return count === 3 ? ["inside", "straight", "inside"] : count === 2 ? ["inside", "inside"] : ["straight"];
}

/*
 * Where card i of a row is drawn. "count" is every card in the row's loop (the
 * projects plus their copies), "offset" is how far the row has moved. Returns null
 * when the card is far off screen, otherwise { tx, turn, scale, z }.
 */
export function placeCard(shape, i, count, offset, width, cardW, step) {
  var total = step * count;
  var half = width / 2;
  var p = (i * step + offset) % total;
  if (p < 0) p += total;
  var x0 = p - total / 2 + half - cardW / 2;
  var center = x0 + cardW / 2;
  var d = (center - half) / half; // -1 at the left edge, 1 at the right edge
  if (d < -1.45 || d > 1.45) return null;
  if (shape !== "inside") return { tx: x0, turn: 0, scale: 1, z: null, d: d };
  // Inside of a cylinder: cards grow, turn inward, and spread out toward both
  // ends (gentler on narrow screens, so cards don't crowd)
  var k = Math.max(0.4, Math.min(1, width / 1100));
  var ad = Math.min(Math.abs(d), 1.2);
  return {
    tx: x0 + (center - half) * 0.28 * k * ad * ad,
    turn: -d * 30 * (0.5 + 0.5 * k),
    scale: 1 + 0.5 * k * ad * ad,
    z: Math.round(ad * 20),
    d: d,
  };
}

/*
 * The showcase spans the full width beside the sidebar (the whole screen on phones).
 * Returns its left edge and width in screen pixels.
 */
export function showcaseSpan() {
  var side = document.querySelector(".side");
  var sideRect = side ? side.getBoundingClientRect() : null;
  var sideFixed = side && getComputedStyle(side).position === "fixed";
  var left = sideRect && !sideFixed && sideRect.width < window.innerWidth ? sideRect.right : 0;
  var right = document.documentElement.clientWidth;
  return { left: left, width: right - left };
}

// Hand-off from the homepage wall to the projects page
var HANDOFF_KEY = "wall-to-projects";

export function setHandoff(data) {
  try {
    sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(Object.assign({ t: Date.now() }, data)));
  } catch (e) {}
}

export function takeHandoff() {
  try {
    var raw = sessionStorage.getItem(HANDOFF_KEY);
    sessionStorage.removeItem(HANDOFF_KEY);
    var h = JSON.parse(raw || "null");
    return h && Date.now() - h.t < 8000 ? h : null;
  } catch (e) {
    return null;
  }
}
