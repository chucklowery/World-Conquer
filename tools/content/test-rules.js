#!/usr/bin/env node
// RULES.INI validator, read-back checker and CI fixture (ADR-0008).
"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const crypto=require("node:crypto");
const rules=require("./rules.js");

const names=rules.engineNames();
const shipped=fs.readFileSync(rules.source,"utf8");
const errorsOf=text=>rules.validate(text,names).errors;

// Engine names come from the C++ sources.
for(const n of ["FACT","NUKE","PROC","PYLE","WEAP","GTWR","HQ","SBAG","BRIK"])assert(names.buildings.has(n),n);
for(const n of ["MCV","HARV","TCAR","JEEP","MTNK"])assert(names.units.has(n),n);
assert(names.infantry.has("E1"));assert(names.aircraft.has("ORCA"));
assert(names.weapons.has("WEAPON_CHAIN_GUN"));assert(names.warheads.has("WARHEAD_HE"));
assert.equal(names.buildings.size,66);assert.equal(names.units.size,23);
assert.equal(names.infantry.size,20);assert.equal(names.aircraft.size,5);
// Only the first 32 building types fit TechnoTypeClass::Pre.
assert(names.prerequisites.has("NUKE")&&names.prerequisites.has("EYE"));
assert(names.prerequisites.size<=32&&names.prerequisites.size<names.buildings.size);
const late=[...names.buildings].find(b=>!names.prerequisites.has(b));

// The shipped file is valid and sets every roster type's owner.
assert.deepEqual(errorsOf(shipped),[]);
const want=rules.expected(shipped);
for(const t of ["FACT","NUKE","PROC","PYLE","WEAP","GTWR","HQ","SBAG","BRIK","MCV","HARV","TCAR","JEEP","MTNK","E1"])
  assert.equal(want.get(t+".Owner"),"GoodGuy,BadGuy",t);
for(const s of ["AI","IQ","Easy","Normal","Difficult"])assert(rules.parse(shipped).sections.has(s),s);
assert(![...want.keys()].some(k=>k.startsWith("AI.")),"stock sections are not read back");

// Parser: duplicates, stray lines, trailing comments.
const bad=errorsOf("[BRIK]\nCost=1\nCost=2\n[BRIK]\nstray\n[SBAG]\nCost=5 ; cheap\n");
assert(bad.some(e=>/Cost appears twice/.test(e)));
assert(bad.some(e=>/section \[BRIK\] appears twice/.test(e)));
assert(bad.some(e=>/line 5: expected/.test(e)));
assert(bad.some(e=>/no comments after a value/.test(e)));

// Validator: sections, keys, values.
const cases=[
  ["[Brik]\nCost=1","unknown section [Brik]"],
  ["[BRIK]\nCots=1","unknown key Cots"],
  ["[BRIK]\nCost=-5","an integer from 0"],
  ["[BRIK]\nArmor=paper","one of none"],
  ["[BRIK]\nOwner=Nod","GoodGuy, BadGuy"],
  ["[BRIK]\nOwner=GoodGuy,GoodGuy","GoodGuy, BadGuy"],
  ["[BRIK]\nPrerequisite=XYZ","not XYZ"],
  [`[BRIK]\nPrerequisite=${late}`,`not ${late}`],
  ["[E1]\nROT=5","unknown key ROT"],
  ["[E1]\nPower=5","unknown key Power"],
  ["[MTNK]\nPrimary=WEAPON_LASERGUN","a weapon section name"],
  ["[WEAPON_M16]\nRange=99","a decimal from 0 to 40"],
  ["[WARHEAD_SA]\nVerses=100%,100%,100%,100%","five percentages"],
  ["[GoodGuy]\nFirePower=0","a decimal from 0.01"],
  ["[GoodGuy]\nBuildDelay=1","unknown key BuildDelay"],
  ["[AI]\nDefenseRatio=1.5","a decimal from 0 to 1"],
  ["[AI]\nParanoid=maybe","yes or no"],
  ["[IQ]\nGuardArea=x","an integer"],
  ["[Normal]\nBuildSlowdown=perhaps","yes or no"],
];
for(const [text,msg] of cases){
  const e=errorsOf(text);
  assert(e.some(x=>x.includes(msg)),`${JSON.stringify(text)}: ${JSON.stringify(e)}`);
}
for(const ok of ["[BRIK]\nOwner=BadGuy,GoodGuy\nPrerequisite=NUKE,PROC","[MTNK]\nPrimary=none\nROT=5",
  "[WARHEAD_SA]\nVerses=100%,50,25.5%,0,400","[WEAPON_M16]\nRange=4.75","[AI]\nParanoid=no\nAttackInterval=.5"])
  assert.deepEqual(errorsOf(ok),[],ok);

// Read-back comparison.
assert(rules.sameValue("GoodGuy,BadGuy","BadGuy,GoodGuy"));
assert(rules.sameValue("none","none"));assert(!rules.sameValue("NUKE","none"));
assert(rules.sameValue("4.75","4.75"));assert(rules.sameValue("1.1","1.0996"));
assert(rules.sameValue("100%,50%,25%,75%,30%","100%,50%,25%,75%,30.08%"));
assert(!rules.sameValue("100","101"));assert(!rules.sameValue("steel","wood"));
const logOf=(m,extra="")=>[...m].map(([k,v])=>`[browser-event] rules key=${k} value=${v}`).join("\n")+
  `\n[browser-event] rules applied=${m.size} owners=15 errors=0\n`+extra;
assert.deepEqual(rules.checkLog(shipped,logOf(want)).problems,[]);
const off=new Map(want);off.set("BRIK.Cost","999");off.delete("SBAG.Cost");
const r=rules.checkLog(shipped,logOf(off,"[browser-event] rules-error section=X key=Y reason=z\n")).problems;
assert(r.some(p=>/BRIK.Cost: file \d+, engine 999/.test(p)));
assert(r.some(p=>/SBAG.Cost: not logged/.test(p)));
assert(r.some(p=>/rules-error section=X/.test(p)));
assert(rules.checkLog(shipped,"").problems.includes("no `rules applied` line"));
// The last logged value wins (owners are re-applied after a roster switch).
assert.deepEqual(rules.checkLog(shipped,logOf(want)+"[browser-event] rules key=SBAG.Owner value=GoodGuy,BadGuy\n").problems,[]);

// Pack step and fixture.
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"wc-rules-"));
try{
  const game=path.join(tmp,"game");fs.mkdirSync(game);
  assert.deepEqual(rules.build(game),["RULES.INI"]);
  assert.equal(fs.readFileSync(path.join(game,"RULES.INI"),"utf8"),shipped);
  const broken=path.join(tmp,"broken.ini");fs.writeFileSync(broken,"[Brik]\nCost=1\n");
  assert.throws(()=>rules.build(game,broken),/unknown section \[Brik\]/);
  const sha=b=>crypto.createHash("sha256").update(b).digest("hex");
  fs.writeFileSync(path.join(tmp,"pack.json"),JSON.stringify({schema:1,files:[
    {path:"RULES.INI",bytes:shipped.length,sha256:sha(shipped)}]}));
  assert.deepEqual(rules.fixture(tmp),rules.FIXTURE);
  const fixed=fs.readFileSync(path.join(game,"RULES.INI"),"utf8"),fx=rules.expected(fixed);
  assert.equal(fx.get("BRIK.Cost"),"123");assert.equal(fx.get("SBAG.Owner"),"BadGuy");
  assert.equal(fx.get("SBAG.Cost"),want.get("SBAG.Cost"));
  assert.equal(fx.size,want.size);
  const entry=JSON.parse(fs.readFileSync(path.join(tmp,"pack.json"),"utf8")).files[0];
  assert.equal(entry.bytes,Buffer.byteLength(fixed));assert.equal(entry.sha256,sha(fixed));
}finally{fs.rmSync(tmp,{recursive:true,force:true});}

console.log(`RULES.INI tests passed (${want.size} per-type values, ${cases.length} rejection cases)`);
