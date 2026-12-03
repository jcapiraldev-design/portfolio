/*
 * Projects page: search, type filters, and sorting at the top decide which projects
 * appear in the moving showcase (see projects-marquee.js).
 */
import { initProjectsMarquee } from "./projects-marquee.js";
import { projects } from "../data/projects.js";
import { newestFirst, takeHandoff } from "../components/showcase-geometry.js";

function initProjectsPage() {
  // The moving showcase shows every project that matches the filters
  var showcase = initProjectsMarquee();
  var chipsEl = document.getElementById("chips");
  var q = document.getElementById("q");
  var sortEl = document.getElementById("sort");
  var countEl = document.getElementById("result-count");
  var emptyEl = document.getElementById("empty");

  var params = new URLSearchParams(location.search);
  var state = {
    type: params.get("type") || "All",
    q: params.get("q") || "",
    sort: params.get("sort") || "new",
  };
  q.value = state.q;
  sortEl.value = state.sort;

  document.getElementById("total-line").textContent =
    projects.length + " live websites I’ve built or worked on. Search by name or filter by type.";

  // Filter buttons, built from the "type" of each project
  var counts = {};
  projects.forEach(function (p) {
    counts[p.type] = (counts[p.type] || 0) + 1;
  });
  var types = ["All"].concat(Object.keys(counts).sort());
  chipsEl.innerHTML = types
    .map(function (t) {
      var n = t === "All" ? projects.length : counts[t];
      return (
        '<li><button type="button" class="chip" data-type="' +
        t.replace(/"/g, "&quot;") +
        '">' +
        t +
        "<span>" +
        n +
        "</span></button></li>"
      );
    })
    .join("");
  if (types.indexOf(state.type) === -1) state.type = "All";

  // The same filter as a dropdown for phones and tablets
  var typeSelect = document.getElementById("type-select");
  if (typeSelect) {
    typeSelect.innerHTML = types
      .map(function (t) {
        var n = t === "All" ? projects.length : counts[t];
        var label = t === "All" ? "All types" : t;
        return '<option value="' + t.replace(/"/g, "&quot;") + '">' + label + " (" + n + ")</option>";
      })
      .join("");
    typeSelect.addEventListener("change", function () {
      state.type = typeSelect.value;
      render();
    });
  }

  function matches(p) {
    if (state.type !== "All" && p.type !== state.type) return false;
    if (!state.q) return true;
    var hay = [p.name, p.type, p.role, (p.tech || []).join(" "), p.url, p.year].join(" ").toLowerCase();
    return state.q
      .toLowerCase()
      .split(/\s+/)
      .every(function (w) {
        return hay.indexOf(w) !== -1;
      });
  }

  function sorted(list) {
    return list.slice().sort(function (a, b) {
      if (state.sort === "name") return a.name.localeCompare(b.name);
      return newestFirst(a, b);
    });
  }

  function saveToUrl() {
    var p = new URLSearchParams();
    if (state.type !== "All") p.set("type", state.type);
    if (state.q) p.set("q", state.q);
    if (state.sort !== "new") p.set("sort", state.sort);
    var qs = p.toString();
    try {
      history.replaceState(null, "", location.pathname + (qs ? "?" + qs : ""));
    } catch (e) {}
  }

  function render() {
    if (typeSelect) typeSelect.value = state.type;
    Array.prototype.forEach.call(chipsEl.querySelectorAll(".chip"), function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-type") === state.type ? "true" : "false");
    });
    var list = sorted(projects.filter(matches));
    countEl.textContent = list.length ? list.length + (list.length === 1 ? " project" : " projects") : "";
    showcase.update(list);
    emptyEl.hidden = list.length !== 0;
    saveToUrl();
  }

  chipsEl.addEventListener("click", function (e) {
    var b = e.target.closest(".chip");
    if (!b) return;
    state.type = b.getAttribute("data-type");
    render();
  });
  q.addEventListener("input", function () {
    state.q = q.value.trim();
    render();
  });
  sortEl.addEventListener("change", function () {
    state.sort = sortEl.value;
    render();
  });
  document.getElementById("clear").addEventListener("click", function () {
    state.type = "All";
    state.q = "";
    q.value = "";
    render();
    q.focus();
  });

  render();
  arriveFromWall();
}

/*
 * Arriving from the homepage wall (see home/wall-to-projects.js): the wall has
 * already turned into these rows, centered on a dark screen. The page opens with the
 * rows in that same spot and the same dark backdrop; the dark fades away while the
 * rows glide down into place and the heading, search, and filters fade in above them.
 */
function arriveFromWall() {
  var handoff = takeHandoff();
  if (!handoff) return;
  var root = document.documentElement;
  root.classList.add("from-wall");
  var dark = document.createElement("div");
  dark.className = "w2p-dark is-leaving";
  dark.setAttribute("aria-hidden", "true");
  document.body.appendChild(dark);
  var pm = document.getElementById("pm");
  var dy = handoff.top - (pm.getBoundingClientRect().top + window.scrollY);
  if (Math.abs(dy) > 1 && pm.animate) {
    pm.animate([{ transform: "translateY(" + dy + "px)" }, { transform: "none" }], {
      duration: 700,
      easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
    });
  }
  setTimeout(function () {
    root.classList.remove("from-wall");
    if (dark.parentNode) dark.parentNode.removeChild(dark);
  }, 1300);
}

initProjectsPage();
