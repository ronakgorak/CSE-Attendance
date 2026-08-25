// src/data/sections.js
// Central registry of all sections. Add more rosters as you get them —
// just create a new JSON file in this folder (same shape as III-CSE-B.json)
// and register it below.

import rosterA from "./III-CSE-A.json";
import rosterB from "./III-CSE-B.json";
import rosterC from "./III-CSE-C.json";
import rosterD from "./III-CSE-D.json";
import rosterE from "./III-CSE-E.json";
import rosterF from "./III-CSE-F.json";

export const SECTIONS = {
  "III-CSE-A": { label: "III CSE A", roster: rosterA },
  "III-CSE-B": { label: "III CSE B", roster: rosterB },
  "III-CSE-C": { label: "III CSE C", roster: rosterC },
  "III-CSE-D": { label: "III CSE D", roster: rosterD },
  "III-CSE-E": { label: "III CSE E", roster: rosterE },
  "III-CSE-F": { label: "III CSE F", roster: rosterF },
};

export const SECTION_IDS = Object.keys(SECTIONS);
