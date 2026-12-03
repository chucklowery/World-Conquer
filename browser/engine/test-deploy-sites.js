"use strict";
// Unit tests for deploy-sites.js (MCV deploy sites for the browser tests).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const d = require("./deploy-sites.js");

const SCENARIOS = path.join(__dirname, "../../game/content/scenarios");
const chebyshev = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
const model = name => d.loadMap(d.scenarioFile(name));

// Scenario names as the engine logs them ("[browser-event] scenario-start").
assert.match(d.scenarioFile("SCM96EA.INI"), /long-valley\.json$/);
assert.match(d.scenarioFile("scm95ea"), /crossroads\.json$/);
assert.match(d.scenarioFile("SCM94EA"), /foundry-test-range\.json$/);
assert.equal(d.scenarioFile("SCM99EA.INI"), null);
assert.equal(d.scenarioFile(null), null);

// The yard's placement footprint is 3x3 with its top-left one cell north-west
// of the MCV (List32 plus the BIB2 apron one row down; unit.cpp, bdata.cpp).
const rock = {blocked: (x, y) => (x === 5 && y === 5 ? "LAND_ROCK" : null)};
assert.deepEqual(d.footprintBlocks(rock, [6, 6]), ["5,5:LAND_ROCK"]);
assert.deepEqual(d.footprintBlocks(rock, [4, 4]), ["5,5:LAND_ROCK"]);
assert.deepEqual(d.footprintBlocks(rock, [5, 5]), ["5,5:LAND_ROCK"]);
assert.deepEqual(d.footprintBlocks(rock, [7, 6]), []);
assert.deepEqual(d.footprintBlocks(rock, [6, 7]), []);

// Every start slot of every shipped map gets enough good sites.
const files = fs.readdirSync(SCENARIOS).filter(f => f.endsWith(".json"));
assert.ok(files.length >= 3, "expected the shipped skirmish maps");
for (const file of files) {
  const m = d.loadMap(path.join(SCENARIOS, file));
  assert.equal(m.waypoints.length, 6, file + ": six start slots");
  for (const spawn of m.waypoints) {
    const sites = d.deploySites(m, spawn);
    const where = `${file} spawn ${spawn}`;
    assert.ok(sites.length >= 3, `${where}: only ${sites.length} deploy sites`);
    for (const s of sites) {
      const dist = chebyshev(s, spawn);
      assert.ok(dist >= d.MIN_DISTANCE && dist <= d.MAX_DISTANCE, `${where}: site ${s} is ${dist} cells away`);
      assert.deepEqual(d.footprintBlocks(m, s), [], `${where}: site ${s} is blocked`);
      for (let y = s[1] - 1 - d.CRYSTAL_MARGIN; y <= s[1] + 1 + d.CRYSTAL_MARGIN; y++)
        for (let x = s[0] - 1 - d.CRYSTAL_MARGIN; x <= s[0] + 1 + d.CRYSTAL_MARGIN; x++)
          assert.ok(!m.crystal.has(x + "," + y), `${where}: site ${s} is next to crystal at ${x},${y}`);
    }
    for (let i = 0; i < sites.length; i++)
      for (let j = i + 1; j < sites.length; j++)
        assert.ok(chebyshev(sites[i], sites[j]) >= d.SITE_SPACING, `${where}: sites ${sites[i]} and ${sites[j]} too close`);
  }
}

// The model against CI history (deploy attempts in 201 matches, 2026-11).
// Cells where the deploy always failed must be blocked; cells where it
// worked must be clear.
const blockedHistory = {
  // Long Valley edge slots: the old retries ended on the central crystal
  // field or the pond's beach (runs 46286630001, 46438932431, 46544308889).
  SCM96EA: [[31, 27], [36, 32], [30, 30], [31, 36], [36, 31], [30, 33], [36, 40]],
  // Foundry Test Range: the old second try, blocked in all 109 matches.
  SCM94EA: [[15, 15], [48, 48], [36, 13], [36, 50], [15, 48], [48, 15]],
};
const clearHistory = {
  SCM96EA: [[52, 25], [11, 38], [52, 38], [11, 25]],
  SCM95EA: [[45, 45], [36, 46], [18, 45], [45, 18], [36, 17], [18, 18]],
  SCM94EA: [[20, 19], [20, 44], [38, 39], [35, 42], [35, 21], [38, 24]],
};
for (const [name, cells] of Object.entries(blockedHistory))
  for (const c of cells) assert.notDeepEqual(d.footprintBlocks(model(name), c), [], `${name} ${c} should be blocked`);
for (const [name, cells] of Object.entries(clearHistory))
  for (const c of cells) assert.deepEqual(d.footprintBlocks(model(name), c), [], `${name} ${c} should be clear`);

// The Long Valley edge slots get sites away from the central field.
const lv = model("SCM96EA");
for (const spawn of [[31, 18], [31, 45]]) {
  const sites = d.deploySites(lv, spawn);
  for (const s of sites) assert.ok(Math.abs(s[1] - 31) >= 8, `Long Valley spawn ${spawn}: site ${s} is in the centre`);
}

// Foundry Test Range, edge start at (53,10) (win-match, run 46808331628, job
// 143214735305): the spawn and all four chosen sites failed to deploy, with
// the MCV standing on each site. Every footprint is statically clear and away
// from the crystal field to the south-west, so the blocker was dynamic (units
// or a click that gave no deploy order), not the model. Pin the model's answer
// for that start: sites in view of the corner, none on or next to crystal. The
// engine now logs each blocking cell (`deploy-blocked`, unit.cpp) and the test
// records it with the attempt, so a repeat names its cause.
const foundry = model("SCM94EA");
const corner = [53, 10];
assert.deepEqual(d.footprintBlocks(foundry, corner), [], "Foundry (53,10): the spawn is statically clear");
const cornerSites = d.deploySites(foundry, corner);
assert.deepEqual(cornerSites, [[53, 15], [48, 7], [56, 15], [51, 5]], "Foundry (53,10): sites as CI chose them");
for (const s of cornerSites) {
  assert.deepEqual(d.footprintBlocks(foundry, s), [], `Foundry (53,10): site ${s} is statically clear`);
  assert.ok(s[0] <= foundry.map.x + foundry.map.width - 3, `Foundry (53,10): site ${s} leaves the yard inside the map`);
}

console.log("deploy-sites tests passed");
