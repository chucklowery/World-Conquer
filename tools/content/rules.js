// RULES.INI validator and pack step (roadmap M7; ADR-0008 decision 6).
//
// game/content/rules/RULES.INI is the single source for the browser
// build's balance, difficulty and AI values. The pack build validates it
// here and copies it loose into /game; the engine applies it
// (browser/engine/type_rules.cpp) and logs a `rules-error` line for
// anything it cannot apply, which fails every CI match job.
//
// Engine names (types, weapons, warheads, building order) are read from the
// C++ sources, so the validator cannot drift from the engine.
//
//   node tools/content/rules.js check [file]          validate, print a summary
//   node tools/content/rules.js fixture <dataDir>     CI fixture pack (decision 8)
//   node tools/content/rules.js log <match.log> [--fixture] [--full-tech-tree]
//                                                     check a match log's read-back
"use strict";
const fs=require("fs"),path=require("path"),crypto=require("crypto");
const root=path.resolve(__dirname,"..","..");
const source=path.join(root,"game","content","rules","RULES.INI");

function parse(text){
  const sections=new Map(),errors=[];let current=null;
  text.split(/\r?\n/).forEach((raw,i)=>{
    const line=raw.trim(),at="line "+(i+1);
    if(!line||line.startsWith(";"))return;
    const head=/^\[([^\]]+)\]$/.exec(line);
    if(head){
      current=head[1];
      if(sections.has(current))errors.push(`${at}: section [${current}] appears twice`);
      else sections.set(current,new Map());
      return;
    }
    const eq=line.indexOf("=");
    if(!current||eq<1){errors.push(`${at}: expected [Section] or Key=Value`);return;}
    const key=line.slice(0,eq).trim(),value=line.slice(eq+1).trim();
    if(/;/.test(value))errors.push(`${at}: no comments after a value ([${current}] ${key})`);
    const entries=sections.get(current);
    if(entries.has(key))errors.push(`${at}: [${current}] ${key} appears twice`);
    entries.set(key,value);
  });
  return {sections,errors};
}

// Engine names from the C++ sources.
function engineNames(dir=path.join(root,"tiberiandawn")){
  const read=f=>fs.readFileSync(path.join(dir,f),"utf8");
  const enumNames=(text,name)=>{
    const m=new RegExp("typedef enum "+name+"\\b[^{]*\\{([\\s\\S]*?)\\}").exec(text);
    if(!m)throw Error("enum "+name+" not found");
    return m[1].replace(/\/\/.*$/gm,"").replace(/#ifdef\s+\w+|#endif|#else/g,"").split(",").map(s=>s.trim().split(/\s|=/)[0])
      .filter(s=>s&&!/_(NONE|COUNT|FIRST)$/.test(s));
  };
  const defines=read("defines.h");
  const types=(file,cls)=>{
    const out=new Map();
    const re=new RegExp("static "+cls+" const\\s+\\w+\\(\\s*(\\w+)\\s*,(?:\\s*//[^\\n]*)?\\s*\\w+\\s*,(?:\\s*//[^\\n]*)?\\s*\"([A-Z0-9]+)\"","g");
    for(let m;(m=re.exec(read(file)));)out.set(m[1],m[2]);
    return out;
  };
  const structs=types("bdata.cpp","BuildingTypeClass"),units=types("udata.cpp","UnitTypeClass"),
    infantry=types("idata.cpp","InfantryTypeClass"),aircraft=types("aadata.cpp","AircraftTypeClass");
  const order=enumNames(defines,"StructType");
  return {
    buildings:new Set(structs.values()),
    // Only the first 32 building types fit TechnoTypeClass::Pre (an int).
    prerequisites:new Set(order.slice(0,32).map(e=>structs.get(e)).filter(Boolean)),
    units:new Set(units.values()),infantry:new Set(infantry.values()),aircraft:new Set(aircraft.values()),
    weapons:new Set(enumNames(defines,"WeaponType")),warheads:new Set(enumNames(defines,"WarheadType")),
  };
}

const ARMOR=["none","wood","aluminum","steel","concrete"];
const int=(lo,hi)=>v=>/^-?\d+$/.test(v)&&+v>=lo&&+v<=hi?null:`an integer from ${lo} to ${hi}`;
const dec=(lo,hi)=>v=>/^(\d+(\.\d*)?|\.\d+)$/.test(v)&&+v>=lo&&+v<=hi?null:`a decimal from ${lo} to ${hi}`;
const bool=v=>/^(yes|no|true|false|1|0)$/i.test(v)?null:"yes or no";
const oneOf=list=>v=>list.includes(v.toLowerCase())?null:"one of "+list.join(", ");

// Stock sections the engine already reads (rules.cpp): keys and types.
const STOCK={
  AI:{AttackInterval:dec(0,255),AttackDelay:dec(0,255),InfantryReserve:int(0,1e6),InfantryBaseMult:int(0,100),
    PowerSurplus:int(0,10000),BaseSizeAdd:int(0,100),RefineryRatio:dec(0,1),RefineryLimit:int(0,100),
    BarracksRatio:dec(0,1),BarracksLimit:int(0,100),WarRatio:dec(0,1),WarLimit:int(0,100),DefenseRatio:dec(0,1),
    DefenseLimit:int(0,100),AARatio:dec(0,1),AALimit:int(0,100),ObeliskRatio:dec(0,1),ObeliskLimit:int(0,100),
    HelipadRatio:dec(0,1),HelipadLimit:int(0,100),CompEasyBonus:bool,Paranoid:bool,PowerEmergency:dec(0,1)},
  IQ:Object.fromEntries(["MaxIQLevels","SuperWeapons","Production","GuardArea","RepairSell","AutoCrush","Scatter",
    "ContentScan","Aircraft","Harvester","SellBack"].map(k=>[k,int(0,255)])),
};
const DIFF={FirePower:dec(0.01,10),Groundspeed:dec(0.01,10),Airspeed:dec(0.01,10),Armor:dec(0.01,10),ROF:dec(0.01,10),
  Cost:dec(0.01,10),RepairDelay:dec(0,10),BuildDelay:dec(0,10),BuildSlowdown:bool,BuildTime:dec(0.01,10),
  DestroyWalls:bool,ContentScan:bool};
for(const s of ["Easy","Normal","Difficult"])STOCK[s]=DIFF;
const FACTION=Object.fromEntries(["FirePower","Groundspeed","Airspeed","Armor","ROF","Cost","BuildTime"].map(k=>[k,dec(0.01,10)]));

function typeKeys(kind,names){
  const weapon=v=>v.toLowerCase()==="none"||names.weapons.has(v)?null:"a weapon section name or none";
  const keys={Cost:int(0,32767),Strength:int(1,65535),Armor:oneOf(ARMOR),Sight:int(0,255),Speed:int(0,255),
    Primary:weapon,Secondary:weapon,TechLevel:int(0,255),
    Prerequisite:v=>{
      if(v.toLowerCase()==="none")return null;
      const bad=v.split(",").map(s=>s.trim()).filter(s=>!names.prerequisites.has(s));
      return bad.length?"building names that can be prerequisites (not "+bad.join(", ")+") or none":null;
    },
    Owner:v=>{
      const parts=v.split(",").map(s=>s.trim());
      return parts.length&&parts.every(p=>p==="GoodGuy"||p==="BadGuy")&&new Set(parts).size===parts.length?
        null:"GoodGuy, BadGuy or GoodGuy,BadGuy";
    }};
  if(kind==="unit"||kind==="aircraft")keys.ROT=int(0,255);
  if(kind==="building"){keys.Power=int(0,32767);keys.Drain=int(0,32767);keys.Capacity=int(0,65535);}
  return keys;
}

function validate(text,names=engineNames()){
  const {sections,errors}=parse(text);
  const verses=v=>{
    const p=v.split(",").map(s=>s.trim().replace(/%$/,""));
    return p.length===5&&p.every(x=>!dec(0,400)(x))?null:"five percentages from 0 to 400";
  };
  for(const [section,entries] of sections){
    let keys;
    if(STOCK[section])keys=STOCK[section];
    else if(section==="GoodGuy"||section==="BadGuy")keys=FACTION;
    else if(names.weapons.has(section))keys={Damage:int(0,255),ROF:int(0,255),Range:dec(0,40)};
    else if(names.warheads.has(section))keys={Spread:int(0,255),Verses:verses};
    else if(names.buildings.has(section))keys=typeKeys("building",names);
    else if(names.units.has(section))keys=typeKeys("unit",names);
    else if(names.infantry.has(section))keys=typeKeys("infantry",names);
    else if(names.aircraft.has(section))keys=typeKeys("aircraft",names);
    else{errors.push(`unknown section [${section}]`);continue;}
    for(const [key,value] of entries){
      if(!keys[key]){errors.push(`[${section}] unknown key ${key}`);continue;}
      const want=keys[key](value);
      if(want)errors.push(`[${section}] ${key}=${value}: expected ${want}`);
    }
  }
  return {sections,errors};
}

// Pack step: validate the source and copy it loose into /game.
function build(gameDir,file=source){
  const text=fs.readFileSync(file,"utf8");
  const {errors}=validate(text);
  if(errors.length)throw Error("RULES.INI is invalid:\n  "+errors.join("\n  "));
  fs.writeFileSync(path.join(gameDir,"RULES.INI"),text);
  return ["RULES.INI"];
}
build.sources={"RULES.INI":"game/content/rules/RULES.INI"};

// Compare the engine's read-back log with the file (CI, ADR-0008 decision 7).
// Lists (Owner, Prerequisite) compare as sets; numbers, and comma-separated
// numbers such as Verses, compare within the precision the engine stores
// (1/256 for fixed-point values and percentages, %.4g for ranges).
function sameValue(want,got){
  const list=v=>v.toLowerCase()==="none"?[]:v.split(",").map(x=>x.trim().toUpperCase()).sort();
  const w=list(want),g=list(got);
  if(w.length!==g.length)return false;
  return w.every((x,i)=>{
    const a=parseFloat(x),b=parseFloat(g[i]);
    if(/^-?(\d+\.?\d*|\.\d+)%?$/.test(x)&&!Number.isNaN(b))return Math.abs(a-b)<=Math.max(0.01,Math.abs(a)*0.005);
    return x===g[i];
  });
}

// Every per-type, weapon, warhead and faction value the file sets, keyed
// SECTION.Key (the stock [AI], [IQ] and difficulty sections are read by
// rules.cpp and not logged).
function expected(text){
  const {sections}=parse(text),out=new Map();
  for(const [section,entries] of sections){
    if(STOCK[section])continue;
    for(const [key,value] of entries)out.set(section+"."+key,value);
  }
  return out;
}

// Check a match log: no rules-error lines, a `rules applied` line, and the
// last logged value of every expected key matches. `overrides` replaces
// expected values (the fixture; Owner in full-tech-tree mode).
function checkLog(text,log,overrides={}){
  const problems=[],seen=new Map();
  for(const line of log.split(/\r?\n/)){
    if(/\[browser-event\] rules-error /.test(line))problems.push(line.slice(line.indexOf("rules-error")));
    const m=/\[browser-event\] rules key=(\S+) value=(.*)$/.exec(line);
    if(m)seen.set(m[1],m[2].trim());
  }
  const applied=/\[browser-event\] rules applied=(\d+) owners=(\d+) errors=(\d+)/.exec(log);
  if(!applied)problems.push("no `rules applied` line");
  else if(applied[3]!=="0")problems.push(`rules applied reports errors=${applied[3]}`);
  const want=new Map([...expected(text),...Object.entries(overrides)]);
  for(const [key,value] of want){
    if(value===null)continue;
    if(!seen.has(key))problems.push(`${key}: not logged`);
    else if(!sameValue(value,seen.get(key)))problems.push(`${key}: file ${value}, engine ${seen.get(key)}`);
  }
  return {problems,checked:[...want.values()].filter(v=>v!==null).length,applied:applied?+applied[1]:0};
}

// CI fixture (ADR-0008 decision 8): one changed Cost and one changed Owner in
// a built pack. pack.json carries each file's size and SHA-256, which the
// page checks, so it is updated too.
const FIXTURE={cost:{section:"BRIK",value:"123"},owner:{section:"SBAG",value:"BadGuy"}};
function fixture(dataDir){
  const file=path.join(dataDir,"game","RULES.INI");
  let text=fs.readFileSync(file,"utf8");
  const set=(section,key,value)=>{
    const re=new RegExp("(\\["+section+"\\][^\\[]*?\\n"+key+"=)[^\\r\\n]*");
    if(!re.test(text))throw Error(`fixture: [${section}] ${key} not found`);
    text=text.replace(re,"$1"+value);
  };
  set(FIXTURE.cost.section,"Cost",FIXTURE.cost.value);
  set(FIXTURE.owner.section,"Owner",FIXTURE.owner.value);
  const {errors}=validate(text);
  if(errors.length)throw Error("fixture is invalid: "+errors.join("; "));
  fs.writeFileSync(file,text);
  const packPath=path.join(dataDir,"pack.json"),pack=JSON.parse(fs.readFileSync(packPath,"utf8"));
  const entry=pack.files.find(f=>f.path==="RULES.INI");
  if(!entry)throw Error("fixture: pack.json has no RULES.INI");
  const data=Buffer.from(text);
  entry.bytes=data.length;entry.sha256=crypto.createHash("sha256").update(data).digest("hex");
  fs.writeFileSync(packPath,JSON.stringify(pack,null,2)+"\n");
  return FIXTURE;
}

module.exports={parse,validate,engineNames,build,expected,sameValue,checkLog,fixture,FIXTURE,source};

if(require.main===module){
  try{
    const [cmd,arg]=process.argv.slice(2);
    if(cmd==="check"){
      const text=fs.readFileSync(arg||source,"utf8"),{sections,errors}=validate(text);
      if(errors.length)throw Error("RULES.INI is invalid:\n  "+errors.join("\n  "));
      console.log(`RULES.INI valid: ${sections.size} sections, ${expected(text).size} per-type values`);
    }else if(cmd==="log"&&arg){
      const flags=process.argv.slice(4),fix=flags.includes("--fixture");
      const file=fix?null:source,text=fs.readFileSync(source,"utf8");
      const overrides={};
      if(fix){overrides[FIXTURE.cost.section+".Cost"]=FIXTURE.cost.value;overrides[FIXTURE.owner.section+".Owner"]=FIXTURE.owner.value;}
      // Full tech tree keeps the stock faction split (ADR-0008 addendum).
      if(flags.includes("--full-tech-tree"))for(const k of expected(text).keys())if(k.endsWith(".Owner"))overrides[k]=null;
      const {problems,checked,applied}=checkLog(text,fs.readFileSync(arg,"utf8"),overrides);
      if(problems.length)throw Error("RULES.INI read-back failed:\n  "+problems.join("\n  "));
      console.log(`RULES.INI read-back: ${checked} values match, rules applied=${applied}`+(file?"":" (fixture)"));
    }else if(cmd==="fixture"&&arg){
      console.log("Rules fixture:",JSON.stringify(fixture(arg)));
    }else throw Error("Usage: node tools/content/rules.js check [file] | fixture <dataDir> | log <match.log> [--fixture] [--full-tech-tree]");
  }catch(e){console.error(e.message||e);process.exitCode=1;}
}
