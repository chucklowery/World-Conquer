#!/usr/bin/env node
// M7a2: summarise the seeded AI matrix (browser-engine.yml ai-matrix) and
// check its gate: every match ends within the limit.
//
//   node browser/engine/ai-matrix-summary.js <dir> [limitMinutes]
//
// <dir> holds one folder per match, each with the stock-scenario audit and
// log (the artifacts, or local runs laid out the same way). Prints a
// Markdown table; exits 1 if a match did not end within the limit.
"use strict";
const fs=require("node:fs"),path=require("node:path");

function summarise(audit,log){
  const player=audit.playerHouse;
  const others=re=>[...log.matchAll(re)].filter(m=>m[1]!==player&&m[1]!=="none");
  const placed=others(/\[browser-event\] placed name=(?:\S+) house=(\S+)/g).length;
  const placedNames=[...log.matchAll(/\[browser-event\] placed name=(\S+) house=(\S+)/g)]
    .filter(m=>m[2]!==player&&m[2]!=="none").map(m=>m[1]);
  const towers=placedNames.filter(n=>n==="GTWR"||n==="ATWR").length;
  const attacks=[...log.matchAll(/\[browser-event\] ai-attack house=(\S+) frame=(\d+) wave=(\d) forced=\d hunters=(\d+)/g)]
    .filter(m=>/^Multi\d$/.test(m[1])&&m[1]!==player); // not the neutral or special houses
  const o=audit.observed||{};
  return {
    map:audit.map||"?",seed:o.seed?o.seed.value:null,difficulty:o.difficulty||"?",
    minutes:typeof o.minutes==="number"?o.minutes:null,ended:!!o.ended,result:o.result||null,
    placed,towerShare:placedNames.length?towers/placedNames.length:0,
    checks:attacks.length,waves:attacks.filter(m=>m[3]==="1").length,
    firstWaveMinutes:(()=>{const w=attacks.find(m=>m[3]==="1");return w?Math.round(+w[2]/90)/10:null;})(), // 15 frames/s
    kills:others(/\[browser-event\] killed name=\S+ house=\S+ by=(\S+)/g).length,
    error:audit.error?String(audit.error).split("\n")[0]:null,
  };
}

function main(){
  const [dir,limitArg]=process.argv.slice(2);
  if(!dir)throw Error("Usage: node browser/engine/ai-matrix-summary.js <dir> [limitMinutes]");
  const limit=Number(limitArg||30);
  const rows=[];
  for(const name of fs.readdirSync(dir).sort()){
    const d=path.join(dir,name),auditPath=path.join(d,"stock-scenario-audit.json");
    if(!fs.statSync(d).isDirectory())continue;
    if(!fs.existsSync(auditPath)){rows.push({name,missing:true});continue;}
    const log=fs.existsSync(path.join(d,"stock-scenario-log.txt"))?fs.readFileSync(path.join(d,"stock-scenario-log.txt"),"utf8"):"";
    rows.push({name,...summarise(JSON.parse(fs.readFileSync(auditPath,"utf8")),log)});
  }
  // The gate is for the default difficulty; easy and hard are reported only.
  const gated=r=>r.missing||r.difficulty==="normal"||r.difficulty==="?";
  const pass=r=>!r.missing&&r.ended&&r.minutes!==null&&r.minutes<=limit;
  const pct=x=>Math.round(x*100)+"%";
  const g=rows.filter(gated);
  console.log(`### AI matrix: ${g.filter(pass).length} of ${g.length} normal-difficulty matches ended within ${limit} minutes\n`);
  console.log("| Match | Map | Seed | Difficulty | Minutes | Result | Built | Tower share | Attack checks | Waves | First wave (game min) | Kills | Gate |");
  console.log("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for(const r of rows){
    if(r.missing){console.log(`| ${r.name} | | | | | no audit | | | | | | | fail |`);continue;}
    console.log(`| ${r.name} | ${r.map} | ${r.seed??"?"} | ${r.difficulty} | ${r.minutes??"?"} | ${r.ended?r.result:"no end"} | ${r.placed} | `+
      `${pct(r.towerShare)} | ${r.checks} | ${r.waves} | ${r.firstWaveMinutes??"none"} | ${r.kills} | ${!gated(r)?"report":pass(r)?"pass":"fail"} |`);
  }
  const errors=rows.filter(r=>r.error);
  if(errors.length)console.log("\n"+errors.map(r=>`- ${r.name}: ${r.error}`).join("\n"));
  // A run of easy and hard only has nothing to gate.
  if(!rows.length||!g.every(pass))process.exitCode=1;
  // Difficulty evidence: the same maps and seeds at each level.
  const levels=[...new Set(rows.filter(r=>!r.missing).map(r=>r.difficulty))];
  if(levels.length>1){
    console.log("\n| Difficulty | Matches | Ended | Mean minutes | Mean built | Mean kills | Mean waves |\n| --- | --- | --- | --- | --- | --- | --- |");
    const mean=(a,f)=>a.length?Math.round(a.reduce((t,r)=>t+(f(r)||0),0)/a.length*10)/10:"n/a";
    for(const l of levels){
      const a=rows.filter(r=>r.difficulty===l&&!r.missing),e=a.filter(r=>r.ended);
      console.log(`| ${l} | ${a.length} | ${e.length} | ${mean(e,r=>r.minutes)} | ${mean(a,r=>r.placed)} | ${mean(a,r=>r.kills)} | ${mean(a,r=>r.waves)} |`);
    }
  }
}

module.exports={summarise};
if(require.main===module){try{main();}catch(e){console.error(e.message||e);process.exitCode=1;}}
