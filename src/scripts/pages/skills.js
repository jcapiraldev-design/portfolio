/*
 * Skills page: live project counts and links on each skill, the scroll reveal, and
 * the background logo that comes forward when you hover a skill.
 */
import { initSkillLinks } from "../home/skill-links.js";
import { initSkillsReveal } from "../home/skills-reveal.js";
import { initSkillsFocus } from "./skills-focus.js";
import { arriveFromHome } from "../components/page-morph.js";

// Arriving from the homepage skill tiles (see home/page-morphs.js)
arriveFromHome("skills");

initSkillLinks();
initSkillsReveal();
initSkillsFocus();
