/*
 * Homepage sections that turn into the page they link to (like the wall turning
 * into the projects showcase, see wall-to-projects.js). The shared parts (dark
 * backdrop, lifting elements, fetching the next page, hand-off) are in
 * components/page-morph.js.
 *
 *   About ("More about me")      The career cards fly off to the places on the world
 *                                map behind the About page, in the order they
 *                                happened, and the routes between them light up.
 *   Case Studies (a story card)  The card grows into the top of its full story.
 *   Case Studies ("View all")    The three cards turn into the overview at the top
 *                                of the Case Studies page.
 *   Skills ("See all skills")    The logos lift off the skill tiles and drift out into
 *                                the cloud of logos behind the Skills page.
 *
 * Each one ends exactly as the next page begins, so the page change can't be seen.
 * Opening a link in a new tab, "reduce motion", or a slow connection: the link works
 * as a normal link.
 */
import {
  reduceMotion,
  isPlainClick,
  onScreen,
  fetchPage,
  openStage,
  closeStage,
  isBusy,
  lift,
  adopt,
  place,
  box,
  fly,
  fade,
  wait,
  go,
  initStageEvents,
} from "../components/page-morph.js";

export function initPageMorphs() {
  initStageEvents();
  bind('.career-more[href="/about/"]', ".career-roles", aboutMorph);
  bind('.cs-teaser[href^="/case-studies/"]', ".cs-teasers", caseMorph);
  bind('#cases .more a[href="/case-studies/"]', ".cs-teasers", caseMorph);
  bind('#skills a[href="/skills/"]', ".skills-core", skillsMorph);
}

function bind(selector, sourceSelector, run) {
  Array.prototype.forEach.call(document.querySelectorAll(selector), function (link) {
    link.addEventListener("click", function (e) {
      if (isBusy() || document.documentElement.classList.contains("w2p")) {
        e.preventDefault();
        return;
      }
      if (!isPlainClick(e) || reduceMotion.matches) return;
      var source = document.querySelector(sourceSelector);
      if (!source || !onScreen(source, 60)) return; // nothing on screen to animate
      e.preventDefault();
      var href = link.getAttribute("href");
      run(link, href).catch(function () {
        closeStage();
        window.location.href = href;
      });
    });
  });
}

// Waits for the next page's markup; gives up (plain page load) if it takes too long
function needPage(page) {
  return page.then(function (doc) {
    if (!doc) throw new Error("page not loaded");
    return doc;
  });
}

/* =====================================================================
   Skills: the logos drift out into the logo cloud
   ===================================================================== */
function skillsMorph(link, href) {
  var page = fetchPage(href);
  var stage = openStage("skills");
  return wait(160)
    .then(function () {
      return needPage(page);
    })
    .then(function (doc) {
      var cloudSrc = doc.querySelector(".page-bg.bg-logos");
      if (!cloudSrc) throw new Error("no cloud");

      // The tiles, lifted above the dark
      var tiles = Array.prototype.filter.call(
        document.querySelectorAll(".skills-core .core-tile"),
        function (t) {
          return onScreen(t);
        },
      );
      var lifted = tiles.map(function (t) {
        return lift(t);
      });

      // The Skills page's background, lit up, with every logo hidden for now
      var cloud = adopt(cloudSrc);
      cloud.classList.add("is-lit");
      var logos = Array.prototype.slice.call(cloud.querySelectorAll(".bg-logo"));
      logos.forEach(function (l) {
        l.style.opacity = "0";
      });

      var landed = [];
      var longest = 0;
      lifted.forEach(function (tile, i) {
        Array.prototype.forEach.call(tile.el.querySelectorAll(".core-logos img"), function (img) {
          var name = (img.getAttribute("src").match(/([a-z0-9]+)\.svg$/) || [])[1];
          var target = cloud.querySelector('.bg-logo[data-logo="' + name + '"]');
          if (!target) return;
          var from = box(img.getBoundingClientRect());
          var to = box(target.querySelector("img").getBoundingClientRect());
          // A copy of the logo flies to its place in the cloud and grows into it
          var flyer = document.createElement("img");
          flyer.src = img.getAttribute("src");
          flyer.alt = "";
          flyer.className = "morph-logo";
          place(flyer, { left: to.x, top: to.y, width: to.w, height: to.h });
          stage.layer.appendChild(flyer);
          img.style.visibility = "hidden";
          var delay = 60 + i * 70;
          longest = Math.max(longest, delay + 650);
          fly(flyer, from, to, { at: "to", delay: delay, duration: 650 }).finished.then(function () {
            target.style.opacity = "";
            flyer.remove();
          });
          landed.push(target);
        });
        // The tile itself fades back as its logo leaves
        fly(
          tile.el,
          tile.box,
          { x: tile.box.x, y: tile.box.y + 16, w: tile.box.w * 0.96, h: tile.box.h },
          {
            fade: "out",
            delay: 60 + i * 70,
            duration: 500,
          },
        );
      });

      // The rest of the cloud appears around them
      logos.forEach(function (l, k) {
        if (landed.indexOf(l) >= 0) return;
        var d = 260 + ((k * 37) % 300);
        l.animate(
          [
            { opacity: 0, transform: "scale(0.6)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 420, delay: d, easing: "ease-out" },
        ).finished.then(function () {
          l.style.opacity = "";
        });
        longest = Math.max(longest, d + 420);
      });

      return wait(longest + 60);
    })
    .then(function () {
      go(href, { kind: "skills" });
    });
}

/* =====================================================================
   About: the career cards fly to the places on the world map
   ===================================================================== */
// Each card (oldest first) and the map pins it lands on
var CAREER_PINS = {
  2: ["home"], // Lifedata Systems: the Philippines
  1: ["nl", "au"], // MicroSourcing: clients in the Netherlands and Australia
  0: ["jp"], // LH Creatives: clients in Japan
};

function aboutMorph(link, href) {
  var page = fetchPage(href);
  var stage = openStage("about");
  return wait(160)
    .then(function () {
      return needPage(page);
    })
    .then(function (doc) {
      var mapSrc = doc.querySelector(".page-bg.bg-map");
      if (!mapSrc) throw new Error("no map");
      // The career card, lifted above the dark; its jobs fly out of it in light text,
      // then the card fades away
      var strip = lift(document.querySelector(".career-strip"));
      var lifted = Array.prototype.map.call(strip.el.querySelectorAll(".career-roles > li"), function (li) {
        return { el: li, box: box(li.getBoundingClientRect()) };
      });
      strip.el.classList.add("morph-strip");
      fade(strip.el, 1, 0, { delay: 420, duration: 380 });

      // The About page's world map, lit up, with the pins and routes hidden for now
      var map = adopt(mapSrc);
      map.classList.add("is-lit");
      var image = map.querySelector("image");
      var pins = map.querySelectorAll(".map-pin");
      var arcs = map.querySelectorAll(".map-arc");
      var pin = { home: pins[0], jp: pins[1], nl: pins[2], au: pins[3] };
      var arcTo = { jp: arcs[0], nl: arcs[1], au: arcs[2] };
      Array.prototype.forEach.call(pins, function (p) {
        p.style.opacity = "0";
      });
      Array.prototype.forEach.call(arcs, function (a) {
        a.style.opacity = "0";
      });
      Array.prototype.forEach.call(map.querySelectorAll(".map-label"), function (t) {
        t.style.opacity = "0";
      });
      if (image)
        fade(image, 0, getComputedStyle(image).opacity, { duration: 500 }).finished.then(clear(image));

      // Oldest job first: each card shrinks into a glowing dot on its place
      var order = [2, 1, 0];
      var end = 0;
      order.forEach(function (index, step) {
        var card = lifted[index];
        if (!card) return;
        var delay = 120 + step * 170;
        CAREER_PINS[index].forEach(function (key, n) {
          var p = pin[key];
          if (!p) return;
          var dot = p.querySelector("circle:not(.map-ring)").getBoundingClientRect();
          var cx = dot.left + dot.width / 2;
          var cy = dot.top + dot.height / 2;
          var size = 18;
          var target = { x: cx - size / 2, y: cy - (size / 2) * (card.box.h / card.box.w), w: size, h: 0 };
          if (n === 0) {
            card.el.classList.add("morph-flying");
            fly(card.el, card.box, target, { fade: "out", delay: delay, duration: 600 });
          }
          var landAt = delay + 480;
          popPin(p, landAt);
          labelFor(map, key, landAt);
          if (arcTo[key])
            fade(arcTo[key], 0, 0.75, { delay: landAt + 120, duration: 360 }).finished.then(
              clear(arcTo[key]),
            );
          end = Math.max(end, landAt + 520);
        });
      });
      return wait(end);
    })
    .then(function () {
      go(href, { kind: "about" });
    });
}

function popPin(p, delay) {
  var xy = (p.getAttribute("transform").match(/[-\d.]+/g) || [0, 0]).map(Number);
  var at = "translate(" + xy[0] + "px, " + xy[1] + "px)";
  p.animate(
    [
      { opacity: 0, transform: at + " scale(2.4)" },
      { opacity: 1, transform: at + " scale(1)" },
    ],
    { duration: 380, delay: delay, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)", fill: "both" },
  ).finished.then(clear(p));
}

// The place names, in the same order as the pins
function labelFor(map, key, delay) {
  var labels = map.querySelectorAll(".map-label");
  var at = { home: 0, jp: 1, nl: 2, au: 3 }[key];
  if (labels[at]) fade(labels[at], 0, 1, { delay: delay, duration: 360 }).finished.then(clear(labels[at]));
}

// Once an element's animation ends, it keeps its normal look
function clear(el) {
  return function () {
    el.style.opacity = "";
  };
}

/* =====================================================================
   Case Studies: a story card grows into its full story,
   or all three cards turn into the overview
   ===================================================================== */
function caseMorph(link, href) {
  var page = fetchPage(href);
  var stage = openStage("cases");
  var hash = href.split("#")[1] || "";
  return wait(160)
    .then(function () {
      return needPage(page);
    })
    .then(function (doc) {
      var codeSrc = doc.querySelector(".page-bg.bg-code");
      if (codeSrc) adopt(codeSrc).classList.add("is-lit");

      var list = document.querySelector(".cs-teasers");
      var area = list.getBoundingClientRect(); // same width as the Case Studies page content
      var cards = Array.prototype.slice.call(list.querySelectorAll(".cs-teaser"));
      var lifted = cards.map(function (c) {
        return lift(c);
      });

      if (hash) return oneStory(doc, hash, link, cards, lifted, area);
      return overview(doc, lifted, area);
    })
    .then(function (handoff) {
      go(href, handoff);
    });
}

// The clicked card grows into the top of its story; the others step back
function oneStory(doc, hash, link, cards, lifted, area) {
  var source = doc.getElementById(hash);
  if (!source) throw new Error("no story");
  var wrap = document.createElement("section");
  wrap.className = "cs-list";
  wrap.appendChild(document.importNode(source, true));
  place(wrap, { left: area.left, top: 120, width: area.width, height: 0 });
  wrap.style.height = "auto";
  document.querySelector(".morph-layer").appendChild(wrap);
  var story = wrap.querySelector(".cs-card");

  var to = box(story.getBoundingClientRect());
  var picked = cards.indexOf(link);
  lifted.forEach(function (card, i) {
    if (i === picked) {
      fly(card.el, card.box, to, { fade: "out", fadeFrom: 0.05, fadeTo: 0.4, duration: 700 });
    } else {
      fly(
        card.el,
        card.box,
        { x: card.box.x, y: card.box.y + 40, w: card.box.w * 0.94, h: card.box.h },
        {
          fade: "out",
          duration: 420,
        },
      );
    }
  });
  var from = lifted[picked] ? lifted[picked].box : to;
  story.style.transformOrigin = "0 0";
  fly(story, from, to, { at: "to", fade: "in", fadeFrom: 0.05, fadeTo: 0.45, duration: 700 });
  return wait(760).then(function () {
    return { kind: "cases", top: to.y };
  });
}

// The three cards turn into the overview cards
function overview(doc, lifted, area) {
  var source = doc.querySelector(".cs-overview");
  if (!source) throw new Error("no overview");
  var ov = adopt(source);
  place(ov, { left: area.left, top: 0, width: area.width, height: 0 });
  ov.style.height = "auto";
  var h = ov.getBoundingClientRect().height;
  var top = Math.round(Math.max(90, (window.innerHeight - h) / 2));
  ov.style.top = top + "px";

  var items = ov.querySelectorAll("li");
  lifted.forEach(function (card, i) {
    var item = items[i];
    if (!item) return;
    var to = box(item.getBoundingClientRect());
    fly(card.el, card.box, to, { fade: "out", delay: i * 80, duration: 650 });
    fly(item, card.box, to, { at: "to", fade: "in", delay: i * 80, duration: 650 });
  });
  return wait(650 + 2 * 80 + 60).then(function () {
    return { kind: "cases", top: top };
  });
}
