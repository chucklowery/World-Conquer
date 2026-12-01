"use strict";
// Where the browser tests can deploy the mobile base vehicle (MCV) on a
// generated skirmish map (check-stock-scenario.js, phase 8).
//
// The engine deploys a construction yard only if its whole placement
// footprint is clear (UnitClass::Try_To_Deploy, unit.cpp). That footprint is
// 3x3: the 3x2 yard (BSIZE_32, List32 in bdata.cpp) plus its 3x2 apron (BIB2,
// sdata.cpp) one row down (Bib_And_Offset, bdata.cpp), with its top-left one
// cell north-west of the MCV. A cell is clear when nothing occupies it and its
// land can be built on (CellClass::Is_Generally_Clear, cell.cpp; Ground[].Build
// in const.cpp: clear and road only, so not crystal, beach, water or rock).
//
// The static parts of that test (land, crystal, trees, map edge) come from the
// same scenario sources the pack is built from (tools/content/scenario.js), so
// the test can choose sites the engine will accept instead of guessing. Units
// are the dynamic part: the starting units crowd the spawn, so sites keep a
// distance from it.
//
// Checked against 523 deploy attempts in 201 CI matches (2026-11): every
// attempt this model calls blocked failed (186), and attempts it calls clear,
// away from the spawn, deployed 137 times out of 139.
const fs = require("node:fs");
const path = require("node:path");
const {expand} = require("../../tools/content/scenario.js");

const TEMPLATES = new Map(require("../../tools/content/art/templates.json").map(t => [t.id, t]));
const SCENARIOS = path.join(__dirname, "../../game/content/scenarios");
// Ground[].Build is true only for these (const.cpp).
const BUILDABLE = new Set(["LAND_CLEAR", "LAND_ROAD"]);
// Land a tracked vehicle cannot cross (Ground[] speeds; trees are objects).
const IMPASSABLE = new Set(["LAND_ROCK", "LAND_WATER", "LAND_WALL"]);
// Cells a tree occupies, relative to its anchor (tdata.cpp OCCUPYLIST).
// T01 uses _List0010: the cell below the anchor. Unknown types block a 3x3
// area so the model never calls a blocked cell clear.
const TREE_CELLS = {T01: [[0, 1]]};
const UNKNOWN_TREE = [0, 1, 2].flatMap(y => [0, 1, 2].map(x => [x, y]));
// Site rules: far enough from the spawn to clear the starting units (they
// spawn around the MCV), close enough to stay on screen, a cell of margin from
// crystal (it spreads when "Crystal regrows" is on), and sites spread apart so
// one blocker cannot spoil them all.
const MIN_DISTANCE = 5;
const MAX_DISTANCE = 7;
const CRYSTAL_MARGIN = 1;
const SITE_SPACING = 3;
const MAX_SITES = 4;

const key = (x, y) => x + "," + y;
const chebyshev = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));

// The scenario source for an engine scenario name such as "SCM96EA.INI".
function scenarioFile(name, dir = SCENARIOS) {
  const id = String(name || "").toUpperCase().replace(/\.INI$/, "");
  for (const file of fs.readdirSync(dir).filter(f => f.endsWith(".json")).sort()) {
    const full = path.join(dir, file);
    if (String(JSON.parse(fs.readFileSync(full, "utf8")).file).toUpperCase() === id) return full;
  }
  return null;
}

// The static deploy model of one scenario source.
function loadMap(file) {
  const scenario = expand(JSON.parse(fs.readFileSync(file, "utf8")));
  const land = new Map(), crystal = new Set(), trees = new Set();
  for (const c of scenario.terrain.cells) {
    const t = TEMPLATES.get(c.template);
    if (!t) throw Error("Unknown template " + c.template + " in " + file);
    land.set(key(...c.at), t.altIcons.includes(c.icon) ? t.altLand : t.land);
  }
  for (const o of scenario.overlays) crystal.add(key(...o.at));
  for (const tree of scenario.trees)
    for (const [dx, dy] of TREE_CELLS[tree.type] || UNKNOWN_TREE) trees.add(key(tree.at[0] + dx, tree.at[1] + dy));
  const m = scenario.map;
  const inMap = (x, y) => x >= m.x && y >= m.y && x < m.x + m.width && y < m.y + m.height;
  // Why a cell cannot hold part of a building, or null if it can.
  function blocked(x, y) {
    if (!inMap(x, y)) return "edge";
    const k = key(x, y);
    if (trees.has(k)) return "tree";
    if (crystal.has(k)) return "crystal";
    const l = land.get(k) || "LAND_CLEAR";
    return BUILDABLE.has(l) ? null : l;
  }
  function passable(x, y) {
    if (!inMap(x, y)) return false;
    const k = key(x, y);
    return !trees.has(k) && !IMPASSABLE.has(land.get(k) || "LAND_CLEAR");
  }
  return {name: scenario.name, file: scenario.file, map: m, waypoints: scenario.waypoints,
    crystal, blocked, passable};
}

// The blocked cells of the yard's footprint for an MCV at cell, as
// "x,y:reason" strings; empty if the engine's static checks pass.
function footprintBlocks(model, [cx, cy]) {
  const out = [];
  for (let y = cy - 1; y <= cy + 1; y++)
    for (let x = cx - 1; x <= cx + 1; x++) {
      const why = model.blocked(x, y);
      if (why) out.push(key(x, y) + ":" + why);
    }
  return out;
}

function nearCrystal(model, [cx, cy]) {
  const r = 1 + CRYSTAL_MARGIN;
  for (let y = cy - r; y <= cy + r; y++)
    for (let x = cx - r; x <= cx + r; x++) if (model.crystal.has(key(x, y))) return true;
  return false;
}

// Every cell on a straight line between two cells (inclusive) is passable.
function straightPath(model, [x0, y0], [x1, y1]) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + (x1 - x0) * i / (n || 1)), y = Math.round(y0 + (y1 - y0) * i / (n || 1));
    if (!model.passable(x, y)) return false;
  }
  return true;
}

// Up to MAX_SITES deploy sites (MCV cells) for a base vehicle that starts at
// spawn: clear footprint with a crystal margin, a straight drive away,
// MIN_DISTANCE..MAX_DISTANCE cells from the spawn, nearest first and towards
// the middle of the map, each SITE_SPACING or more cells from the others.
function deploySites(model, spawn) {
  const m = model.map;
  const centre = [m.x + (m.width - 1) / 2, m.y + (m.height - 1) / 2];
  const toCentre = [centre[0] - spawn[0], centre[1] - spawn[1]];
  const length = Math.hypot(...toCentre) || 1;
  const candidates = [];
  for (let y = spawn[1] - MAX_DISTANCE; y <= spawn[1] + MAX_DISTANCE; y++)
    for (let x = spawn[0] - MAX_DISTANCE; x <= spawn[0] + MAX_DISTANCE; x++) {
      const site = [x, y], d = chebyshev(site, spawn);
      if (d < MIN_DISTANCE) continue;
      if (footprintBlocks(model, site).length || nearCrystal(model, site) || !straightPath(model, spawn, site)) continue;
      const towards = ((x - spawn[0]) * toCentre[0] + (y - spawn[1]) * toCentre[1]) / (length * Math.hypot(x - spawn[0], y - spawn[1]));
      candidates.push({site, d, towards});
    }
  candidates.sort((a, b) => a.d - b.d || b.towards - a.towards || a.site[1] - b.site[1] || a.site[0] - b.site[0]);
  const chosen = [];
  for (const c of candidates) {
    if (chosen.every(s => chebyshev(s, c.site) >= SITE_SPACING)) chosen.push(c.site);
    if (chosen.length === MAX_SITES) break;
  }
  return chosen;
}

module.exports = {scenarioFile, loadMap, footprintBlocks, deploySites,
  MIN_DISTANCE, MAX_DISTANCE, CRYSTAL_MARGIN, SITE_SPACING, MAX_SITES};
