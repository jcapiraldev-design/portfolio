/*
 * About page: words light up as you read, the live local clock, and the career reveal.
 */
import { initAbout } from "../home/about.js";
import { arriveFromHome } from "../components/page-morph.js";

// Arriving from the homepage career cards (see home/page-morphs.js)
arriveFromHome("about");

initAbout();
