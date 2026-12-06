#!/usr/bin/env node
"use strict";
// M2a: exercise the stock VanillaTD menu with real canvas input. Audit is
// written even when an incomplete original pack prevents scenario startup.
const fs=require("node:fs"),path=require("node:path"),http=require("node:http");
// WC_BROWSER selects the engine: chromium (default), firefox or webkit (M4).
const playwright=require("playwright");
const browserName=process.env.WC_BROWSER||"chromium";
if(!["chromium","firefox","webkit"].includes(browserName))throw Error("WC_BROWSER must be chromium, firefox or webkit");
const browserType=playwright[browserName];
const launchOptions={headless:true,args:browserName==="chromium"?["--no-sandbox"]:[]};
const root=path.resolve(__dirname,"../../build/browser-engine");
const report=path.join(root,"stock-scenario-audit.json");
// The site to serve (default: the build directory) and the page to open.
// Results are always written to build/browser-engine, never into the site.
const site=path.resolve(process.env.STOCK_SCENARIO_SITE||root);
const pagePath=process.env.STOCK_SCENARIO_PAGE||"vanillatd.html";
if(!/^[A-Za-z0-9_.-]+\.html(\?[A-Za-z0-9_=&-]*)?$/.test(pagePath))throw Error("Invalid STOCK_SCENARIO_PAGE");
const mime={".html":"text/html",".js":"text/javascript",".wasm":"application/wasm",".json":"application/json"};
const server=http.createServer((req,res)=>{
  let name;
  try { name=decodeURIComponent((req.url||"/").split("?")[0]); }catch {res.writeHead(400);res.end();return;}
  if(!/^\/[A-Za-z0-9_./-]+$/.test(name)||name.split("/").includes("..")){
    res.writeHead(400);res.end("Invalid path");return;
  }
  fs.readFile(path.join(site,name.slice(1)),(err,data)=>{
    if(err){res.writeHead(404);res.end("Missing");return;}
    res.writeHead(200,{"Content-Type":mime[path.extname(name).toLowerCase()]||"application/octet-stream","Cache-Control":"no-store"});
    res.end(data);
  });
});
// Rendered colours of the generated grass tile (theater.js, TERRAIN):
// 8-bit palette value -> 6-bit .PAL -> SDL presents 6-bit << 2.
const {rgbPalette,TERRAIN}=require("../../tools/content/boot-colors.js");
// Deploy sites from the map's own terrain (phase 8).
const deploySites=require("./deploy-sites.js");
const shown=i=>rgbPalette()[i].map(v=>(v>>2)<<2);
const GRASS=[shown(TERRAIN.grass),shown(TERRAIN.grassEdge)];
// Analyse the battlefield inside the canvas screenshot (in the page, so no
// image library is needed). The tactical view is everything below the 16px
// tab bar (640x400 game coordinates) and left of the sidebar when it is open.
async function battlefieldStats(page,png,sidebarOpen){
  return page.evaluate(async ({data,grass,sidebarOpen})=>{
    const img=new Image();img.src="data:image/png;base64,"+data;await img.decode();
    const c=new OffscreenCanvas(img.width,img.height),g=c.getContext("2d");
    g.drawImage(img,0,0);
    const sx=img.width/640,sy=img.height/400;
    const x0=0,y0=Math.ceil(16*sy),x1=Math.floor((sidebarOpen?480:640)*sx),y1=img.height;
    const d=g.getImageData(x0,y0,x1-x0,y1-y0).data;
    let total=0,nonBlack=0,object=0;
    const near=(r,gg,b,[R,G,B])=>Math.abs(r-R)<=8&&Math.abs(gg-G)<=8&&Math.abs(b-B)<=8;
    for(let i=0;i<d.length;i+=4){
      total++;
      const r=d[i],gg=d[i+1],b=d[i+2];
      if(r+gg+b<=48)continue;
      nonBlack++;
      if(!grass.some(col=>near(r,gg,b,col))&&!(gg>r&&gg>b&&r<120&&b<60))object++;
    }
    return {total,nonBlackShare:nonBlack/total,objectShare:object/total};
  },{data:png.toString("base64"),grass:GRASS,sidebarOpen});
}
// The hi-res sidebar occupies x 480..639 (sidebar.h SIDE_X doubled); cameo
// slots are 64x48 (OBJECT_WIDTH/HEIGHT x2) in two columns.
async function sidebarStats(page,png){
  return page.evaluate(async ({data})=>{
    const img=new Image();img.src="data:image/png;base64,"+data;await img.decode();
    const c=new OffscreenCanvas(img.width,img.height),g=c.getContext("2d");
    g.drawImage(img,0,0);
    const sx=img.width/640,sy=img.height/400;
    const share=(x,y,w,h)=>{
      const d=g.getImageData(Math.floor(x*sx),Math.floor(y*sy),Math.max(1,Math.floor(w*sx)),Math.max(1,Math.floor(h*sy))).data;
      let lit=0;for(let i=0;i<d.length;i+=4)if(d[i]+d[i+1]+d[i+2]>48)lit++;
      return lit/(d.length/4);
    };
    let cameoSlotsDrawn=0;
    for(const x of [496,566])for(let y=180;y<380;y+=48)if(share(x,y,60,44)>0.3)cameoSlotsDrawn++;
    return {nonBlackShare:share(480,16,160,384),cameoSlotsDrawn};
  },{data:png.toString("base64")});
}
const audit={schema:1,pathDecision:"pending (Skirmish candidate)",status:"incomplete",
  stage:"startup",misses:[],fatal:null,lastGameLines:[],lastEventLines:[],
  pageErrors:[],screenshots:[],input:[],requiredMisses:[],optionalMisses:[],unclassifiedMisses:[],
  drawn:[],drawnBySource:{},wireframeDrawn:[],hdDrawn:[],hdOffscreen:[],hdRejected:[],hdMissing:[],
  ciSha:process.env.GITHUB_SHA||"local"};
const consoleLines=[];
function parse(rawLine){
  const line=rawLine.replace(/^\[error\]\s*/,"");
  const stage=line.match(/^\[browser-game\] (menu\.enter|menu\.choice|scenario\.request|scenario\.loaded|scenario\.failed)/);
  if(stage)audit.stage=stage[1];
  if(line.startsWith("[browser-game]"))audit.lastGameLines.push(line);
  // Credit changes are frequent; the full log keeps them.
  if(line.startsWith("[browser-event]")&&!line.startsWith("[browser-event] credits "))audit.lastEventLines.push(line);
  if(audit.lastGameLines.length>60)audit.lastGameLines.shift();
  if(audit.lastEventLines.length>60)audit.lastEventLines.shift();
  // M5: every file drawn at least once ([asset-draw], common/ccfile.cpp).
  const drawn=line.match(/^\[asset-draw\] (\S+)/);
  if(drawn&&!audit.drawn.includes(drawn[1]))audit.drawn.push(drawn[1]);
  // ADR-0006: files drawn from their HD sheet ([hd-draw], common/hdlayer.cpp).
  const hd=line.match(/^\[hd-draw\] (\S+)/);
  if(hd&&!audit.hdDrawn.includes(hd[1]))audit.hdDrawn.push(hd[1]);
  // Draws wholly outside the map window (logged as drawn, never on screen),
  // and sheets that do not match their SHP (always a failure).
  const off=line.match(/^\[hd-offscreen\] (\S+)/);
  if(off&&!audit.hdOffscreen.includes(off[1]))audit.hdOffscreen.push(off[1]);
  const rej=line.match(/^\[hd-reject\] (.*)/);
  if(rej)audit.hdRejected.push(rej[1]);
  const miss=line.match(/^\[asset-miss\] (\S+)/);
  if(miss&&!audit.misses.some(x=>x.name===miss[1]))audit.misses.push({name:miss[1],firstSeenStage:audit.stage});
  const fatal=line.match(/^\[browser-game\] fatal=(.*)/);
  if(fatal)audit.fatal=fatal[1];
  // A WebAssembly trap or abort stops the game but does not always raise a
  // page error; treat it as fatal.
  const trap=line.match(/(RuntimeError: .*|Aborted\(.*)$/);
  if(trap&&!audit.fatal)audit.fatal="engine crashed: "+trap[1];
}
// Phase 9: a scripted match with real input only. Positions come from the
// engine's guarded test logs ([browser-event] sidebar-add / sidebar-scroll /
// sidebar-buttons / centered), never from fixed guesses.
async function playMatch(page,{clickGame,screenshot,logText,playerHouse,canvas,stopAfterRefinery}){
  const t0=Date.now();
  const steps=audit.gameplay={steps:[]};
  const step=(name,data={})=>{steps.steps.push({step:name,seconds:Math.round((Date.now()-t0)/1000),...data});};
  const lastMatch=(text,re)=>{let m=null;for(const x of text.matchAll(re))m=x;return m;};
  const waitFor=async(source,timeout,since=0)=>page.waitForFunction(([src,m])=>
    new RegExp(src).test(document.getElementById("log").textContent.slice(m)),[source,since],{timeout});
  const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  async function slot(name){
    const text=await logText();
    const add=lastMatch(text,new RegExp("\\[browser-event\\] sidebar-add strip=(\\d+) index=(\\d+) name="+esc(name)+" x=(\\d+) y=(\\d+) w=(\\d+) h=(\\d+)","g"));
    if(!add)return null;
    const [strip,index,x,y,w,h]=add.slice(1).map(Number);
    const scroll=lastMatch(text,new RegExp("\\[browser-event\\] sidebar-scroll strip="+strip+" top=(\\d+)","g"));
    const buttons=lastMatch(text,new RegExp("\\[browser-event\\] sidebar-buttons strip="+strip+" up=(\\d+),(\\d+) down=(\\d+),(\\d+) w=(\\d+) h=(\\d+)","g"));
    return {strip,index,x,y,w,h,top:scroll?Number(scroll[1]):0,buttons:buttons&&buttons.slice(1).map(Number)};
  }
  // Click a cameo, scrolling its strip first when the slot is out of view
  // (four slots are visible, sidebar.h MAX_VISIBLE).
  async function clickCameo(name,label){
    for(let tries=0;tries<20;tries++){
      const s=await slot(name);
      if(!s)throw Error("Sidebar has no "+name);
      if(s.index>=s.top&&s.index<s.top+4){
        await clickGame(s.x+s.w/2,s.y+(s.index-s.top)*s.h+s.h/2,label);
        return;
      }
      if(!s.buttons)throw Error("Sidebar scroll buttons were not reported");
      const [ux,uy,dx,dy,bw,bh]=s.buttons;
      const since=(await logText()).length;
      if(s.index<s.top)await clickGame(ux+bw/2,uy+bh/2,"Scroll up");
      else await clickGame(dx+bw/2,dy+bh/2,"Scroll down");
      await waitFor("\\[browser-event\\] sidebar-scroll strip="+s.strip,5000,since).catch(()=>{});
    }
    throw Error("Could not bring "+name+" into view");
  }
  // Cells around the yard in rings of growing radius, the side facing the
  // map centre first (the classic map spans cells 1-62; centre 31,31).
  // Out to radius 8 (as far as the view allows): with a cramped start (PR #74
  // run 46222797834: the base vehicle deployed at its fourth spot, among
  // rock and crystal) no 3x3 spot was free within radius 5.
  function placementOffsets(cell){
    const sx=Math.sign(31-cell[0])||1,sy=Math.sign(31-cell[1])||1,out=[];
    for(let r=2;r<=8;r++){
      const ring=[];
      for(let dx=-r;dx<=r;dx++)for(let dy=-r;dy<=r;dy++)if(Math.max(Math.abs(dx),Math.abs(dy))===r)ring.push([dx,dy]);
      ring.sort((a,b)=>(b[0]*sx+b[1]*sy)-(a[0]*sx+a[1]*sy));
      out.push(...ring);
    }
    return out;
  }
  async function centreOn(key,name){
    await page.keyboard.press(key);
    await page.waitForTimeout(800);
    const since=(await logText()).length;
    await page.keyboard.press("Home");
    await waitFor("\\[browser-event\\] centered name="+name+" x=",5000,since);
    const m=(await logText()).slice(since).match(new RegExp("\\[browser-event\\] centered name="+name+" x=(-?\\d+) y=(-?\\d+) cell=(\\d+),(\\d+)"));
    return [Number(m[1]),Number(m[2]),[Number(m[3]),Number(m[4])]];
  }
  async function waitEvent(source,timeout,since){
    return waitFor(source,timeout,since).then(()=>true,()=>false);
  }
  // Build a structure through the sidebar and place it next to the yard.
  async function buildStructure(name,readyTimeout){
    const yardLost=new RegExp("\\[browser-event\\] killed name=FACT house="+esc(playerHouse)+"\\b");
    const requireYard=log=>{
      if(yardLost.test(log))throw Error("Construction yard was destroyed while building or placing "+name);
    };
    const before=await logText();
    requireYard(before);
    await clickCameo(name,"Build "+name);
    const ready="\\[browser-event\\] ready name="+name+" house="+playerHouse;
    if(!await waitEvent(ready+"|"+yardLost.source,readyTimeout,before.length))
      throw Error(name+" did not finish building");
    requireYard(await logText());
    const [yx,yy,yardCell]=await centreOn("h","FACT");
    // Keep one cursor for placement. An event may arrive between clicks.
    const placementSince=(await logText()).length;
    const placed=new RegExp("\\[browser-event\\] placed name="+name+" house="+playerHouse);
    await clickCameo(name,"Place "+name);
    await page.waitForTimeout(500);
    let tried=0,offset;
    // Two passes: units and the harvester standing on cells also make a spot
    // illegal, and they move on, so a full ring search is repeated once
    // after a pause.
    search:
    for(let pass=0;pass<2;pass++){
      if(pass){step("placement-retry",{object:name,tried});await page.waitForTimeout(15000);}
      for(const [cx,cy] of placementOffsets(yardCell)){
        const x=yx+cx*24,y=yy+cy*24;
        if(x<12||x>468||y<28||y>388)continue;
        const log=await logText();
        if(placed.test(log.slice(placementSince)))break search;
        requireYard(log);
        tried++;
        offset=[cx,cy];
        await clickGame(x,y,"Place "+name+" at "+cx+","+cy);
        if(await waitEvent(placed.source+"|"+yardLost.source,1200,placementSince))break search;
      }
    }
    const log=await logText();
    if(!placed.test(log.slice(placementSince))){
      requireYard(log);
      throw Error("Could not find a legal place for "+name+" ("+tried+" spots tried)");
    }
    step("placed",{object:name,offset,tried});
  }
  const credits=async()=>{const m=lastMatch(await logText(),new RegExp("\\[browser-event\\] credits house="+playerHouse+" value=(\\d+)","g"));return m?Number(m[1]):null;};

  // Build times vary with the start position and harvester income; the
  // vehicle factory took 180-230 s locally, so allow 8 minutes per step.
  const STEP_MS=480000;
  await buildStructure("NUKE",STEP_MS);
  const harvestSince=(await logText()).length;
  const creditsBeforeHarvest=await credits();
  await buildStructure("PROC",STEP_MS);
  for(const unit of ["HARV","TCAR"]){
    if(!await waitEvent("\\[browser-event\\] refinery-delivery house="+playerHouse+" unit="+unit,STEP_MS,harvestSince))
      throw Error("The refinery did not deliver "+unit);
  }
  if(stopAfterRefinery)return;
  // Early, while the computer is still building: a controlled unload needs
  // the refinery and its units alive.
  if(cadenceMode)await unloadCadence(page,logText,screenshot);
  // Reserve the factory's 3x3 footprint early and let the harvester work
  // while the factory builds. The refinery unlocks it as soon as it is placed.
  await buildStructure("WEAP",STEP_MS);
  await buildStructure("PYLE",STEP_MS);
  // Infantry from the barracks (units strip).
  let since=(await logText()).length;
  await clickCameo("E1","Train E1");
  if(!await waitEvent("\\[browser-event\\] produced name=E1 house="+playerHouse,STEP_MS,since))throw Error("E1 was not produced");
  step("produced",{object:"E1"});
  // One harvester load must arrive and raise the balance.
  if(!await waitEvent("\\[browser-event\\] harvest-unload house="+playerHouse,STEP_MS,harvestSince))
    throw Error("The harvester did not deliver a load");
  const unload=lastMatch((await logText()).slice(harvestSince),new RegExp("\\[browser-event\\] harvest-unload house="+playerHouse+" value=(\\d+)","g"));
  step("harvest-unload",{value:Number(unload[1])});
  // A vehicle from the vehicle factory.
  since=(await logText()).length;
  const vehicle=(await slot("JEEP"))?"JEEP":(await slot("MTNK"))?"MTNK":null;
  if(!vehicle)throw Error("No vehicle is buildable after the vehicle factory");
  await clickCameo(vehicle,"Build "+vehicle);
  if(!await waitEvent("\\[browser-event\\] produced name="+vehicle+" house="+playerHouse,STEP_MS,since))throw Error(vehicle+" was not produced");
  step("produced",{object:vehicle});
  steps.creditsBeforeHarvest=creditsBeforeHarvest;
  steps.creditsAfterHarvest=await credits();
  // Command units: box-select the tactical view, then move and force-fire.
  const field0=await canvas.screenshot();
  const box=await canvas.boundingBox();
  const at=(x,y)=>[box.x+x/640*box.width,box.y+y/400*box.height];
  await page.mouse.move(...at(8,24));await page.mouse.down();
  await page.mouse.move(...at(470,390),{steps:8});await page.mouse.up();
  await page.waitForTimeout(500);
  await clickGame(120,120,"Move selection");
  await page.waitForTimeout(3000);
  await page.keyboard.down("Control");
  await clickGame(160,300,"Force-fire on ground");
  await page.keyboard.up("Control");
  await page.waitForTimeout(3000);
  const field1=await canvas.screenshot();
  if(field0.equals(field1))throw Error("Orders did not change the battlefield");
  step("commanded");
  // Scroll with the keyboard and with the screen edge (M1 deferred this).
  let before=await canvas.screenshot();
  await page.keyboard.down("ArrowRight");await page.waitForTimeout(1200);await page.keyboard.up("ArrowRight");
  await page.waitForTimeout(400);
  if(before.equals(await canvas.screenshot()))throw Error("Keyboard scrolling did not move the view");
  step("scroll-keyboard");
  before=await canvas.screenshot();
  await page.mouse.move(...at(1,200));await page.waitForTimeout(2000);await page.mouse.move(...at(240,200));
  await page.waitForTimeout(400);
  if(before.equals(await canvas.screenshot()))throw Error("Edge scrolling did not move the view");
  step("scroll-edge");
  await screenshot("base");
  // Let the match run, then record metrics.
  await page.evaluate(()=>{window.WCWatchdog.maxStallMs=0;});
  const heapStart=await page.evaluate(()=>(window.Module&&window.Module.HEAPU8&&window.Module.HEAPU8.length)||null);
  const frames=await page.evaluate(()=>new Promise(resolve=>{
    const d=[];let prev=performance.now(),start=prev;
    function tick(now){d.push(now-prev);prev=now;if(now-start>=120000)resolve(d);else requestAnimationFrame(tick);}
    requestAnimationFrame(tick);}));
  const pct=(v,p)=>{const a=[...v].sort((x,y)=>x-y);return a[Math.min(a.length-1,Math.floor(p*(a.length-1)))];};
  const heapEnd=await page.evaluate(()=>(window.Module&&window.Module.HEAPU8&&window.Module.HEAPU8.length)||null);
  const stall=await page.evaluate(()=>window.WCWatchdog.maxStallMs);
  if(stall>1000)throw Error("Main-thread stall during play: "+stall+"ms");
  await screenshot("after-2-minutes");
  // Pack size as served (raw and gzip), for the M4 size budget.
  const zlib=require("node:zlib"),packDir=path.join(root,"data","game");
  let packRaw=0,packGzip=0;
  for(const f of fs.readdirSync(packDir)){const b=fs.readFileSync(path.join(packDir,f));packRaw+=b.length;packGzip+=zlib.gzipSync(b).length;}
  steps.metrics={schema:1,sha:process.env.GITHUB_SHA||"local",timeToMatchStartMs:audit.timeToMatchStartMs,
    frameP50Ms:pct(frames,0.5),frameP95Ms:pct(frames,0.95),maxStallMs:stall,
    heapBytesAtStart:heapStart,heapBytesAfter2Min:heapEnd,packBytes:packRaw,packGzipBytes:packGzip,
    steps:steps.steps};
  fs.writeFileSync(path.join(root,"stock-scenario-metrics.json"),JSON.stringify(steps.metrics,null,2)+"\n");
  step("ran-2-minutes");
}

// ADR-0010: a Crystal Cart unloads 1.4 times as fast as a harvester.
// Counted from the refinery's raw bails ([browser-event] refinery-bail: load
// steps moved and left), which do not depend on silo space. Test hooks
// (test_hooks.cpp) make the unloads controlled: first the player's carts are
// held and the harvester gets a full load (28 steps), which must take 28
// bails; then the carts are released and a cart gets a full load, which must
// take 20. A free cart would empty a full harvester waiting by the refinery.
const cadenceMode=process.env.STOCK_SCENARIO_UNLOAD_CADENCE==="1";
async function unloadCadence(page,logText,screenshot){
  const r=audit.unloadCadence={};
  // The hook keeps one pending request, applied on the next frame, so wait
  // for the engine to report each one before sending the next.
  const request=async n=>{
    const since=(await logText()).length;
    const res=await page.evaluate(n=>typeof Module._Browser_Test_Request==="function"?Module._Browser_Test_Request(n):-1,n);
    if(res!==1)throw Error("Test hook request "+n+" was refused ("+res+"); is --browser-test-hooks passed?");
    await page.waitForFunction(([m,src])=>new RegExp(src).test(document.getElementById("log").textContent.slice(m)),
      [since,"\\[browser-event\\] test-request request="+n+" "],{timeout:15000});
  };
  // Ask until a unit of the kind is filled (one that is docking is skipped).
  async function fill(n,unit){
    const since=(await logText()).length;
    for(let tries=0;tries<12;tries++){
      await request(n);
      const m=new RegExp("\\[browser-event\\] test-full-load unit="+unit+" id=(-?\\d+)").exec((await logText()).slice(since));
      if(m)return {id:m[1],since};
      await page.waitForTimeout(4000);
    }
    throw Error("The test hook could not give a "+unit+" a full load");
  }
  // The unit's bails from the first after `since` to the one that empties it.
  async function unload(id,since,label){
    const re=new RegExp("\\[browser-event\\] refinery-bail house=\\S+ unit=\\S+ id="+id+" steps=(\\d+) left=(\\d+)","g");
    for(let t=0;t<60;t++){
      await page.waitForTimeout(5000);
      const bails=[...(await logText()).slice(since).matchAll(re)].map(m=>({steps:Number(m[1]),left:Number(m[2])}));
      const end=bails.findIndex(b=>b.left===0);
      if(end>=0){
        const run=bails.slice(0,end+1);
        return {start:run[0].steps+run[0].left,bails:run.length,steps:run.reduce((a,b)=>a+b.steps,0)};
      }
    }
    throw Error("The "+label+" did not finish unloading a full load within 5 minutes");
  }
  const harvester=await fill(5,"HARV");
  r.harvester=await unload(harvester.id,harvester.since,"harvester");
  await request(6);
  const cart=await fill(4,"TCAR");
  r.cart=await unload(cart.id,cart.since,"cart");
  await screenshot("unload-cadence");
  if(r.harvester.start!==28||r.harvester.steps!==28||r.harvester.bails!==28)
    throw Error("A full harvester should unload 28 steps in 28 bails: "+JSON.stringify(r.harvester));
  if(r.cart.start!==28||r.cart.steps!==28||r.cart.bails!==20)
    throw Error("A full cart should unload 28 steps in 20 bails: "+JSON.stringify(r.cart));
}

// M3 automated win (STOCK_SCENARIO_WIN=1). The engine declares a win only
// when the computer has no buildings or units left. The CI-only test hook
// (browser/engine/test_hooks.cpp, enabled by --browser-test-hooks) removes
// all of the computer's forces but one building and stops it selling; the player's own
// starting units then destroy it with real selection and attack orders, and
// the engine's defeat check, win screen and restart run as in normal play.
// M6 settings (STOCK_SCENARIO_SETTINGS=1). Before Play: choose right-click
// orders, scroll speed 6 of 7, K for Stop and "Fit the window" in the play
// view's panel; reload; the choices must persist (conquer.ini on IndexedDB,
// game size in localStorage). After Play the engine must report reading
// them, the MCV is moved and deployed with right clicks (main flow), and in
// the match a right click orders a group while a left click on open ground
// only clears the selection.
const settingsMode=process.env.STOCK_SCENARIO_SETTINGS==="1";
// The full tech tree switch (ADR-0005 addendum). STOCK_SCENARIO_FULL_TREE=1
// turns it on before the first Play (the save test with the stock tree).
const fullTreeMode=process.env.STOCK_SCENARIO_FULL_TREE==="1";
// RULES.INI (ADR-0008). STOCK_SCENARIO_RULES_FIXTURE=1: the pack carries the
// CI fixture (tools/content/rules.js fixture), so the expected values change.
const rules=require("../../tools/content/rules.js");
const rulesFixture=process.env.STOCK_SCENARIO_RULES_FIXTURE==="1";
function checkRules(log){
  const text=fs.readFileSync(path.join(root,"data","game","RULES.INI"),"utf8");
  const shipped=fs.readFileSync(rules.source,"utf8");
  if(rulesFixture===(text===shipped))
    throw Error(rulesFixture?"STOCK_SCENARIO_RULES_FIXTURE=1 but the pack carries the shipped RULES.INI":
      "The pack's RULES.INI differs from game/content/rules/RULES.INI (fixture pack without STOCK_SCENARIO_RULES_FIXTURE=1?)");
  const overrides={};
  // The full tech tree keeps the stock faction split (ADR-0008 addendum).
  if(fullTreeMode)for(const k of rules.expected(text).keys())if(k.endsWith(".Owner"))overrides[k]=null;
  const r=rules.checkLog(text,log,overrides);
  console.log("RULES.INI read-back: "+r.checked+" values checked, rules applied="+r.applied+
    (r.problems.length?"; problems:\n  "+r.problems.join("\n  "):""));
  if(r.problems.length)throw Error("RULES.INI read-back failed: "+r.problems.join("; "));
  return {checked:r.checked,applied:r.applied,fixture:rulesFixture};
}
function checkFixtureBuildLists(log){
  const {section,value}=rules.FIXTURE.owner;
  const lists=[...log.matchAll(/\[browser-event\] build-list when=(\w+) faction=(\w+) types=(\S*)/g)]
    .map(m=>({when:m[1],faction:m[2],types:m[3].split(",").filter(Boolean)}));
  const out={};
  for(const when of process.env.STOCK_SCENARIO_SAVE==="1"?["start","load"]:["start"]){
    const at=lists.filter(l=>l.when===when);
    for(const faction of ["GoodGuy","BadGuy"]){
      const last=at.filter(l=>l.faction===faction).pop();
      if(!last)throw Error("No build-list when="+when+" faction="+faction+" line");
      const has=last.types.includes(section);
      if(has!==(faction===value))
        throw Error("Fixture "+section+".Owner="+value+": "+faction+" build list "+(has?"has":"lacks")+" "+section+" ("+when+")");
      out[when+"."+faction]=last.types.length;
    }
  }
  return out;
}
const ROSTER=/\[browser-event\] roster mode=(\w+) buildable=(\d+)/g;
async function setTechTree(page,on){
  await page.waitForFunction(()=>!document.getElementById("play-stock").disabled,null,{timeout:60000});
  await page.evaluate(()=>{document.getElementById("settings-panel").open=true;});
  const box=page.locator("#set-techtree");
  if(on)await box.check();else await box.uncheck();
  const want=on?"yes":"no";
  await page.waitForFunction(w=>{try{return new TextDecoder().decode(Module.FS.readFile("/game/user/conquer.ini")).includes("FullTechTree="+w);}catch(e){return false;}},want,{timeout:10000});
  await page.waitForTimeout(2000);   // IndexedDB sync
}
async function configureSettings(page,screenshot){
  const r=audit.settings={};
  const ready=()=>page.waitForFunction(()=>!document.getElementById("play-stock").disabled,null,{timeout:60000});
  await ready();
  await page.locator("#settings-panel > summary").click();
  await page.selectOption("#set-orders","right");
  await page.locator("#set-scroll").evaluate(el=>{el.value="6";el.dispatchEvent(new Event("input",{bubbles:true}));});
  await page.locator('#set-keys button[data-key="KeyStop"]').click();
  await page.keyboard.press("k");
  await page.selectOption("#set-size","fit");
  const ini=()=>page.evaluate(()=>{try{return new TextDecoder().decode(Module.FS.readFile("/game/user/conquer.ini"));}catch(e){return "";}});
  // The full tech tree switch writes conquer.ini both ways. It stays off for
  // the match: types without final art would draw wireframes.
  await page.locator("#set-techtree").check();
  if(!/FullTechTree=yes/.test(await ini()))throw Error("Turning on the full tech tree did not write FullTechTree=yes");
  await page.locator("#set-techtree").uncheck();
  if(!/FullTechTree=no/.test(await ini()))throw Error("Turning off the full tech tree did not write FullTechTree=no");
  await page.waitForTimeout(2000);   // IndexedDB sync
  await screenshot("settings-panel");
  r.iniBefore=await ini();
  await page.reload();
  await ready();
  await page.locator("#settings-panel > summary").click();
  r.iniAfter=await ini();
  r.panelAfter=await page.evaluate(()=>({orders:document.getElementById("set-orders").value,
    scroll:document.getElementById("set-scroll").value,size:document.getElementById("set-size").value,
    stop:document.querySelector('#set-keys button[data-key="KeyStop"]').textContent}));
  for(const [re,what] of [[/RightClickOrders=yes/,"right-click orders"],[/ScrollRate=1\b/,"scroll speed"],[/KeyStop=14\b/,"the Stop key"]])
    if(!re.test(r.iniAfter))throw Error("The settings file lost "+what+" after a reload: "+JSON.stringify(r.iniAfter));
  const want={orders:"right",scroll:"6",size:"fit",stop:"K"};
  for(const [k,v] of Object.entries(want))if(r.panelAfter[k]!==v)throw Error("The settings panel shows "+k+"="+r.panelAfter[k]+" after a reload, not "+v);
  await screenshot("settings-reloaded");
}
async function settingsMatch(page,{clickGame,screenshot,logText,playerHouse,canvas}){
  const r=audit.settings;
  const waitLog=(source,timeout,since=0)=>page.waitForFunction(([src,m])=>
    new RegExp(src).test(document.getElementById("log").textContent.slice(m)),[source,since],{timeout});
  const text=await logText();
  const read=/\[browser-event\] settings right-click-orders=(\d) hd-scale=(\d+) scroll-rate=(\d+) game-speed=(\d+) key-stop=(\d+) full-tech-tree=(\d)/.exec(text);
  r.engineRead=read&&read.slice(1).map(Number);
  if(!read||read[1]!=="1"||read[3]!=="1"||read[5]!=="14"||read[6]!=="0")throw Error("The engine did not read the chosen settings: "+(read&&read[0]));
  if(/\[browser-event\] roster mode=full/.test(text)||!/\[browser-event\] roster mode=minimum/.test(text))
    throw Error("The full tech tree was on although the setting is off");
  r.deployOrders=(text.match(/\[browser-event\] right-click-order /g)||[]).length;
  if(!r.deployOrders)throw Error("Deploying with a right click did not log a right-click order");
  // Box-select the tactical view (left drag, as in both schemes).
  const box=await canvas.boundingBox();
  const at=(x,y)=>[box.x+x/640*box.width,box.y+y/400*box.height];
  async function selectAll(){
    await page.mouse.move(...at(8,24));await page.mouse.down();
    await page.mouse.move(...at(470,390),{steps:8});await page.mouse.up();
    await page.waitForTimeout(600);
  }
  await selectAll();
  let since=(await logText()).length;
  await clickGame(120,120,"Right-click: move the group","right");
  await waitLog("\\[browser-event\\] right-click-order action=\\d+ selected=[1-9]",5000,since);
  r.groupOrder=/right-click-order action=(\d+) selected=(\d+)/.exec((await logText()).slice(since)).slice(1).map(Number);
  await page.waitForTimeout(2500);
  await screenshot("settings-right-click");
  await selectAll();
  since=(await logText()).length;
  // Away from the group, which was just sent to (120,120), and from the
  // yard: a left click on one of the player's own objects is a plain select
  // and logs nothing (display.cpp logs only a click that would have been an
  // order). Starting units stand within about four cells of the MCV, which
  // the view centres on (228,208); PR 87 run 47575369273 failed with a jeep
  // starting one cell from (120,120).
  await clickGame(420,330,"Left-click: open ground");
  await waitLog("\\[browser-event\\] left-click (select|deselect)",5000,since);
  const after=(await logText()).slice(since);
  r.leftClick=/left-click (select|deselect)/.exec(after)[1];
  if(/right-click-order/.test(after))throw Error("A left click gave an order with right-click orders on");
  await screenshot("settings-left-click");
}

// M6: browser input conflicts, pausing in a hidden tab, every dialog of the
// options menu within the stall budget, and the leave-page prompt.
let stayOnPage=false;
async function inputMatch(page,{clickGame,screenshot,logText,playerHouse,canvas}){
  const r=audit.browserInput={};
  const waitLog=(source,timeout,since=0)=>page.waitForFunction(([src,m])=>
    new RegExp(src).test(document.getElementById("log").textContent.slice(m)),[source,since],{timeout});
  const last=(text,re)=>{let m=null;for(const x of text.matchAll(re))m=x;return m;};
  const url=page.url();

  // 1. Browser shortcuts. A listener after the page's own records whether
  // each key's default action was prevented; the page must stay put.
  await page.evaluate(()=>{
    window.__wcKeys=[];
    window.addEventListener("keydown",e=>window.__wcKeys.push({code:e.code,ctrl:e.ctrlKey,alt:e.altKey,shift:e.shiftKey,prevented:e.defaultPrevented}));
    window.__wcWheel=[];
    window.addEventListener("wheel",e=>window.__wcWheel.push({ctrl:e.ctrlKey,prevented:e.defaultPrevented}),{passive:true});
    window.__wcMouse=[];
    document.getElementById("canvas").addEventListener("mouseup",e=>window.__wcMouse.push({button:e.button,prevented:e.defaultPrevented}));
  });
  await canvas.focus();
  const keys=["F1","F3","F5","F6","F7","F10","F11","Backspace","Tab","Slash","Quote","PageDown","PageUp","End",
    "Control+s","Control+p","Control+f","Control+d","Control+r","Control+u","Control+l","Control+h","Control+j",
    "Control+Equal","Control+Minus","Control+0","Control+1","Control+2","Control+9",
    "Control+Shift+1","Alt+1","Alt+f","Alt"];
  for(const key of keys){
    await page.keyboard.press(key);
    await page.waitForTimeout(150);
  }
  const box=await canvas.boundingBox();
  await page.mouse.move(box.x+box.width*0.3,box.y+box.height*0.5);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0,-240);
  await page.keyboard.up("Control");
  // Mouse back and forward buttons (CDP: Playwright has no back button).
  const cdp=await page.context().newCDPSession(page);
  for(const button of ["back","forward"]){
    const at={x:box.x+box.width*0.3,y:box.y+box.height*0.5,button,clickCount:1};
    await cdp.send("Input.dispatchMouseEvent",{type:"mousePressed",...at});
    await cdp.send("Input.dispatchMouseEvent",{type:"mouseReleased",...at});
  }
  await page.waitForTimeout(1500);
  const seen=await page.evaluate(()=>({keys:window.__wcKeys,wheel:window.__wcWheel,mouse:window.__wcMouse,
    scrollY:window.scrollY,scrollX:window.scrollX,zoom:window.visualViewport?window.visualViewport.scale:1,
    active:document.activeElement&&document.activeElement.id}));
  r.shortcuts={pressed:keys.length,seen:seen.keys.length,notPrevented:seen.keys.filter(k=>!k.prevented),
    wheel:seen.wheel,mouse:seen.mouse,scroll:[seen.scrollX,seen.scrollY],zoom:seen.zoom,focus:seen.active};
  if(page.url()!==url)throw Error("A browser shortcut navigated the page to "+page.url());
  if(seen.keys.length<keys.length)throw Error("Only "+seen.keys.length+" of "+keys.length+" shortcut key presses reached the page");
  const missed=seen.keys.filter(k=>!k.prevented&&!/^(Control|Shift|Alt)(Left|Right)$/.test(k.code));
  if(missed.length)throw Error("Browser shortcuts not blocked during play: "+JSON.stringify(missed));
  if(!seen.wheel.length||seen.wheel.some(w=>w.ctrl&&!w.prevented))throw Error("Ctrl+wheel zoom not blocked: "+JSON.stringify(seen.wheel));
  if(seen.mouse.filter(m=>m.button>=3).some(m=>!m.prevented))throw Error("Mouse back/forward not blocked: "+JSON.stringify(seen.mouse));
  if(seen.scrollY!==0||seen.scrollX!==0)throw Error("A key scrolled the page: "+[seen.scrollX,seen.scrollY]);
  if(seen.zoom!==1)throw Error("The page zoomed: "+seen.zoom);
  // The engine still gets the keys it uses. Tab toggles its sidebar
  // (sidebar.cpp): bring it back if the presses left it hidden.
  if((await sidebarStats(page,await canvas.screenshot())).nonBlackShare<0.25){
    await page.keyboard.press("Tab");
    await page.waitForTimeout(1500);
  }
  r.shortcuts.sidebarAfterKeys=await sidebarStats(page,await canvas.screenshot());
  if(r.shortcuts.sidebarAfterKeys.nonBlackShare<0.25)throw Error("Tab did not toggle the sidebar back: "+JSON.stringify(r.shortcuts.sidebarAfterKeys));
  // Home centres on the selection.
  {
    const since=(await logText()).length;
    await page.keyboard.press("h");
    await page.waitForTimeout(800);
    await page.keyboard.press("Home");
    await waitLog("\\[browser-event\\] centered name=",5000,since);
  }
  await screenshot("input-shortcuts");

  // 2. Pause while hidden: the page reports hidden, the engine stops
  // advancing frames and the sound is suspended; both resume when shown.
  const setHidden=hidden=>page.evaluate(h=>{
    Object.defineProperty(document,"hidden",{configurable:true,get:()=>h});
    Object.defineProperty(document,"visibilityState",{configurable:true,get:()=>h?"hidden":"visible"});
    document.dispatchEvent(new Event("visibilitychange"));
  },hidden);
  const frameOf=async(what,since)=>{await waitLog("\\[browser-event\\] "+what+" frame=",10000,since);
    return Number(last((await logText()).slice(since),new RegExp("\\[browser-event\\] "+what+" frame=(\\d+)","g"))[1]);};
  let since=(await logText()).length;
  await setHidden(true);
  const pausedAt=await frameOf("paused",since);
  const audioHidden=await page.evaluate(()=>window.WCAudio.contexts.map(c=>c.state));
  await page.waitForTimeout(20000);
  since=(await logText()).length;
  await setHidden(false);
  const resumedAt=await frameOf("resumed",since);
  await page.waitForTimeout(6000);
  since=(await logText()).length;
  await setHidden(true);
  const pausedAgain=await frameOf("paused",since);
  since=(await logText()).length;
  await setHidden(false);
  await frameOf("resumed",since);
  // Showing the tab again must restore drawing: SDL reports it as SHOWN,
  // which once left the game out of focus with no sidebar or dialogs.
  await page.waitForTimeout(1500);
  const sidebarAfter=await sidebarStats(page,await canvas.screenshot());
  r.pause={pausedAt,resumedAt,pausedAgain,audioHidden,sidebarAfter};
  if(sidebarAfter.nonBlackShare<0.25)throw Error("The sidebar is not drawn after the tab was shown again: "+JSON.stringify(sidebarAfter));
  if(resumedAt-pausedAt>1)throw Error("The game ran "+(resumedAt-pausedAt)+" frames while the tab was hidden");
  if(pausedAgain-resumedAt<10)throw Error("The game did not run after the tab was shown again: "+JSON.stringify(r.pause));
  if(audioHidden.some(s=>s==="running"))throw Error("Sound kept running in a hidden tab: "+audioHidden);

  // 3. Modal-loop audit: every dialog the options menu reaches, opened and
  // closed with real input, with no main-thread stall over 250 ms.
  const stalls={};
  const resetStall=()=>page.evaluate(()=>{window.WCWatchdog.maxStallMs=0;});
  const takeStall=async name=>{stalls[name]=await page.evaluate(()=>window.WCWatchdog.maxStallMs);};
  const dialog=async(name,since)=>{await waitLog("\\[browser-event\\] dialog name="+name,10000,since);
    await page.waitForTimeout(800);};
  await resetStall();
  since=(await logText()).length;
  await page.keyboard.press("Escape");
  await waitLog("\\[browser-event\\] options-dialog",10000,since);
  const options=last((await logText()).slice(since),/\[browser-event\] options-dialog(.*)/g)[1];
  const button=name=>{const m=options.match(new RegExp(" "+name+"=(\\d+),(\\d+)"));
    if(!m)throw Error("The options menu has no "+name+" button: "+options);return [Number(m[1]),Number(m[2])];};
  await page.waitForTimeout(800);
  await takeStall("options");
  // Controls, and its visual and sound dialogs.
  await resetStall();since=(await logText()).length;
  await clickGame(...button("game"),"Options: Controls");
  await dialog("controls",since);
  const controls=last((await logText()).slice(since),/dialog name=controls visual=(\d+),(\d+) sound=(\d+),(\d+) ok=(\d+),(\d+)/g).slice(1).map(Number);
  await takeStall("controls");
  for(const [name,x,y] of [["visual",controls[0],controls[1]],["sound",controls[2],controls[3]]]){
    await resetStall();since=(await logText()).length;
    await clickGame(x,y,"Controls: "+name);
    await dialog(name,since);
    await screenshot("dialog-"+name);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(1000);
    await takeStall(name);
  }
  // Stock behaviour: Video returns to Controls, but Audio returns straight
  // to the options menu (gamedlg.cpp), so the options buttons apply again.
  // Save and load dialogs, cancelled.
  await resetStall();since=(await logText()).length;
  await clickGame(...button("save"),"Options: Save");
  await waitLog("\\[browser-event\\] save-dialog style=save",10000,since);
  const saveCancel=last((await logText()).slice(since),/save-dialog style=save entries=\d+ ok=\d+,\d+ cancel=(\d+),(\d+)/g).slice(1).map(Number);
  await page.waitForTimeout(800);
  await clickGame(...saveCancel,"Save dialog: Cancel");
  await page.waitForTimeout(1000);
  await takeStall("save-dialog");
  await resetStall();since=(await logText()).length;
  await clickGame(...button("load"),"Options: Load");
  await waitLog("\\[browser-event\\] save-dialog style=load entries=",10000,since);
  const loadEntries=Number(last((await logText()).slice(since),/save-dialog style=load entries=(\d+)/g)[1]);
  await page.waitForTimeout(800);
  if(loadEntries===0){await page.keyboard.press("Enter");}   // "There are no saved games." OK
  else{const c=last((await logText()).slice(since),/save-dialog style=load entries=\d+ ok=\d+,\d+ cancel=(\d+),(\d+)/g).slice(1).map(Number);
    await clickGame(...c,"Load dialog: Cancel");}
  await page.waitForTimeout(1000);
  await takeStall("load-dialog");
  // Resign and quit ask first; both are answered no.
  for(const [name,label,shows] of [["delete","Options: Resign","surrender"],["quit","Options: Quit","confirm"]]){
    if(name==="quit"){
      // Stock behaviour: the options menu closes after the resign question,
      // whatever the answer (goptions.cpp). Open it again.
      since=(await logText()).length;
      await page.keyboard.press("Escape");
      await waitLog("\\[browser-event\\] options-dialog",10000,since);
      await page.waitForTimeout(800);
    }
    await resetStall();since=(await logText()).length;
    await clickGame(...button(name),label);
    await dialog(shows,since);
    await screenshot("dialog-"+shows);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(1000);
    await takeStall(shows);
  }
  if(/\[browser-event\] match-end /.test(await logText()))throw Error("Answering no to resign or quit ended the match");
  await clickGame(...button("resume"),"Options: Resume");
  await page.waitForTimeout(1000);
  r.dialogStallsMs=stalls;
  const worst=Object.entries(stalls).filter(([,ms])=>ms>250);
  if(worst.length)throw Error("Dialogs stalled the page over 250 ms: "+JSON.stringify(worst));

  // 4. Leaving during a match asks first; answering "stay" keeps the game.
  stayOnPage=true;
  const before=audit.dialogs.length;
  const marker="[browser-test] still here "+Date.now();
  await page.evaluate(m=>{document.getElementById("log").textContent+=m+"\n";},marker);
  await page.evaluate(()=>{setTimeout(()=>location.reload(),0);});
  await page.waitForTimeout(3000);
  stayOnPage=false;
  r.leavePrompt=audit.dialogs.slice(before);
  if(!r.leavePrompt.includes("beforeunload"))throw Error("Reloading during a match did not ask first");
  if(!(await logText()).includes(marker))throw Error("The page reloaded although the player chose to stay");
  await screenshot("input-done");
}

// M6 (ADR-0007): save a skirmish through the options menu, reload the page,
// load the save from the main menu and check the match is the same one and
// still a skirmish the computer keeps playing; then a page that reports a
// different build must refuse the save with a message, not crash.
// Each page's log is kept (priorLogLines) so the final audit covers them all.
const priorLogLines=[];
async function saveMatch(page,ctx){
  const {clickGame,screenshot,logText,playerHouse,canvas}=ctx;
  const s=audit.save={};
  const waitLog=(source,timeout,since=0)=>page.waitForFunction(([src,m])=>
    new RegExp(src).test(document.getElementById("log").textContent.slice(m)),[source,since],{timeout});
  const last=(text,re)=>{let m=null;for(const x of text.matchAll(re))m=x;return m;};
  const EVENT=/\[browser-event\] (saved|loaded) slot=(\d+) mode=(\S+) house=(\S+) credits=(-?\d+) buildings=(\S+)/g;
  const record=m=>({slot:Number(m[2]),mode:m[3],house:m[4],credits:Number(m[5]),buildings:m[6]});
  async function keepLog(){for(const line of (await page.locator("#log").textContent()).split(/\r?\n/))priorLogLines.push(line);}
  // Start the engine on a freshly loaded page and wait for its main menu.
  async function startToMenu(label){
    await page.locator("#play-stock").click();
    await waitLog("\\[browser-event\\] main-menu start=",60000);
    await page.waitForTimeout(1500);
    const menu=last(await logText(),/\[browser-event\] main-menu .*load=(\d+),(\d+)/g);
    const id=last(await logText(),/\[browser-event\] save-id value=(\S+)/g);
    await screenshot(label);
    return {load:[Number(menu[1]),Number(menu[2])],saveId:id?id[1]:null};
  }
  // The save dialog logs its entries and the centres of its OK and Cancel
  // buttons (loaddlg.cpp).
  async function dialogAfter(style,since){
    await waitLog("\\[browser-event\\] save-dialog style="+style+" entries=",15000,since);
    const m=last((await logText()).slice(since),/save-dialog style=\S+ entries=(\d+) ok=(\d+),(\d+) cancel=(\d+),(\d+)/g);
    return {entries:Number(m[1]),ok:[Number(m[2]),Number(m[3])],cancel:[Number(m[4]),Number(m[5])]};
  }
  async function openLoadDialog(menu){
    const since=(await logText()).length;
    await clickGame(menu.load[0],menu.load[1],"Main menu: Load");
    return dialogAfter("load",since);
  }

  // 1. A base worth saving: the yard, a power plant and a refinery.
  await playMatch(page,{...ctx,stopAfterRefinery:true});
  const firstId=last(await logText(),/\[browser-event\] save-id value=(\S+)/g);
  s.saveId=firstId&&firstId[1];
  if(!/^[0-9a-f]{32}$/.test(s.saveId||""))throw Error("The page did not pass a save id: "+s.saveId);

  // 2. Save through the options menu (Esc), with real input.
  let since=(await logText()).length;
  await canvas.focus();
  await page.keyboard.press("Escape");
  await waitLog("\\[browser-event\\] options-dialog",15000,since);
  const options=last((await logText()).slice(since),/\[browser-event\] options-dialog(.*)/g)[1];
  s.optionsDialog=options.trim();
  const button=name=>{const m=options.match(new RegExp(" "+name+"=(\\d+),(\\d+)"));
    if(!m)throw Error("The options menu has no "+name+" button in skirmish: "+options);return [Number(m[1]),Number(m[2])];};
  await screenshot("save-options");
  await clickGame(...button("save"),"Options: Save");
  const saveDialog=await dialogAfter("save",since);
  await page.waitForTimeout(500);
  // The name field has the focus; Enter there only ends editing.
  await page.keyboard.type("CI save");
  await clickGame(...saveDialog.ok,"Save dialog: Save");
  await waitLog("\\[browser-event\\] saved slot=",30000,since);
  const saved=record(last((await logText()).slice(since),EVENT));
  s.saved=saved;
  if(saved.mode!=="skirmish"||saved.house!==playerHouse)throw Error("Unexpected save: "+JSON.stringify(saved));
  if(!/NUKE/.test(saved.buildings)||!/PROC/.test(saved.buildings))throw Error("The save did not see the base: "+JSON.stringify(saved));
  await waitLog("\\[browser-game\\] saves synced after saved",30000,since);
  // The build rules in force when saving (roster.cpp logs each change).
  const rosterAtSave=last(await logText(),ROSTER);
  if(!rosterAtSave)throw Error("The engine did not report its roster mode");
  s.rosterAtSave={mode:rosterAtSave[1],buildable:Number(rosterAtSave[2])};
  if(s.rosterAtSave.mode!==(fullTreeMode?"full":"minimum"))throw Error("The match did not start with the chosen tech tree: "+rosterAtSave[0]);
  await screenshot("saved");
  // The "saved" message shows for 4 s; then resume the game.
  await page.waitForTimeout(5000);
  await clickGame(...button("resume"),"Options: Resume");
  await page.waitForTimeout(2000);

  // 3. Reload the page; IndexedDB keeps /game/user. Turn the full tech tree
  // switch the other way, so the engine starts in the other mode, then load
  // from the main menu: the match must go on with the rules it was saved with.
  await keepLog();
  await page.reload();
  await setTechTree(page,!fullTreeMode);
  const menu=await startToMenu("save-reloaded-menu");
  const rosterAtMenu=last(await logText(),ROSTER);
  if(!rosterAtMenu||rosterAtMenu[1]===s.rosterAtSave.mode)
    throw Error("The engine did not start in the other tech tree mode: "+(rosterAtMenu&&rosterAtMenu[0]));
  if(menu.saveId!==s.saveId)throw Error("The save id changed on reload: "+menu.saveId+" vs "+s.saveId);
  const loadDialog=await openLoadDialog(menu);
  if(loadDialog.entries<1)throw Error("The load dialog lists no saves after a reload");
  await screenshot("load-dialog");
  since=(await logText()).length;
  await clickGame(...loadDialog.ok,"Load dialog: Load");
  await waitLog("\\[browser-event\\] loaded slot=",60000,since);
  const loaded=record(last((await logText()).slice(since),EVENT));
  s.loaded=loaded;
  for(const key of ["slot","mode","house","credits","buildings"])
    if(loaded[key]!==saved[key])throw Error("Loaded "+key+" "+loaded[key]+" differs from saved "+saved[key]);
  const rosterLoaded=last((await logText()).slice(since),ROSTER);
  s.rosterAfterLoad=rosterLoaded&&{mode:rosterLoaded[1],buildable:Number(rosterLoaded[2])};
  if(!rosterLoaded||rosterLoaded[1]!==s.rosterAtSave.mode||Number(rosterLoaded[2])!==s.rosterAtSave.buildable)
    throw Error("The load did not restore the saved tech tree "+JSON.stringify(s.rosterAtSave)+": "+(rosterLoaded&&rosterLoaded[0]));
  await page.waitForTimeout(4000);
  await screenshot("loaded");
  const field=await battlefieldStats(page,await canvas.screenshot(),true);
  s.battlefield=field;
  if(field.nonBlackShare<0.25)throw Error("The loaded match is not drawn: "+JSON.stringify(field));
  // The computer player resumes its plan: it places another structure.
  const loadedAt=(await logText()).length;
  const placedByOther="\\[browser-event\\] placed name=\\S+ house=(?!"+playerHouse+"\\b)\\S+";
  try{await waitLog(placedByOther,360000,loadedAt);}
  catch(e){throw Error("The computer player did not build anything in 6 minutes after the load");}
  s.computerPlaced=last((await logText()).slice(loadedAt),/\[browser-event\] placed name=(\S+) house=(\S+)/g).slice(1,3);
  await screenshot("loaded-ai-built");

  // 4. A page that reports another build refuses the save.
  await keepLog();
  const otherId="0123456789abcdef0123456789abcdef";
  await page.addInitScript(id=>{window.WCTestArgs=(window.WCTestArgs||[]).concat(["--save-id="+id]);},otherId);
  await page.reload();
  const other=await startToMenu("refusal-menu");
  if(other.saveId!==otherId)throw Error("The test save id was not used: "+other.saveId);
  since=(await logText()).length;
  const otherDialog=await openLoadDialog(other);
  if(!new RegExp("\\[browser-event\\] save-refused slot="+saved.slot+" reason=build").test((await logText()).slice(since)))
    throw Error("The load dialog did not mark the save from another build invalid");
  await clickGame(...otherDialog.ok,"Load dialog: Load (another build)");
  await waitLog("\\[browser-event\\] save-refused slot="+saved.slot+" reason=invalid",15000,since);
  await page.waitForTimeout(3000);
  await screenshot("refused");
  if(/\[browser-event\] loaded slot=/.test((await logText()).slice(since)))throw Error("A save from another build was loaded");
  s.refused=true;
}

async function winMatch(page,{clickGame,screenshot,logText,playerHouse,canvas}){
  const t0=Date.now();
  const steps=audit.win={steps:[]};
  const step=(name,data={})=>{steps.steps.push({step:name,seconds:Math.round((Date.now()-t0)/1000),...data});};
  const mark=async()=>(await logText()).length;
  const seen=(src,timeout,from)=>page.waitForFunction(([re,m])=>
    new RegExp(re).test(document.getElementById("log").textContent.slice(m)),[src,from],{timeout}).then(()=>true,()=>false);
  const grab=async(src,from)=>(await logText()).slice(from).match(new RegExp(src));
  async function request(n){
    const result=await page.evaluate(n=>typeof Module._Browser_Test_Request==="function"?
      Module._Browser_Test_Request(n):-1,n);
    if(result!==1)throw Error("Test hook request "+n+" was refused ("+result+"); is --browser-test-hooks passed?");
  }
  const box=await canvas.boundingBox();
  const at=(x,y)=>[box.x+x/640*box.width,box.y+y/400*box.height];
  async function selectVisibleUnits(label){
    await page.mouse.move(...at(8,24));await page.mouse.down();
    await page.mouse.move(...at(470,390),{steps:8});await page.mouse.up();
    await page.waitForTimeout(400);
    step("select",{where:label});
  }
  // 1. Let the computer player start its base (the kept building must be
  //    one it placed, not its construction yard).
  let placed=0;
  for(const deadline=Date.now()+10*60000;Date.now()<deadline;await page.waitForTimeout(5000)){
    placed=[...(await logText()).matchAll(/\[browser-event\] placed name=\S+ house=(\S+)/g)]
      .filter(m=>m[1]!==playerHouse).length;
    if(placed>=2)break;
  }
  if(placed<2)throw Error("The computer player placed "+placed+" buildings in 10 minutes");
  step("computer-built",{placed});
  // 2. Remove all of the computer's forces but one building.
  let from=await mark();
  await request(1);
  if(!await seen("\\[browser-event\\] test-reduced ",10000,from))throw Error("The test hook did not run");
  const reduced=await grab("\\[browser-event\\] test-reduced removed=(\\d+) target=(\\S+) house=(\\S+) cell=(\\d+),(\\d+)",from);
  if(!reduced)throw Error("The computer player had no building to keep");
  const target=reduced[2],aiHouse=reduced[3];
  step("reduced",{removed:Number(reduced[1]),target,house:aiHouse,cell:[Number(reduced[4]),Number(reduced[5])]});
  await screenshot("win-reduced");
  // 3. Select the player's starting units where they are (they start around
  //    the MCV's spawn cell, which the deploy step may have moved away from),
  //    and check that the box selection took.
  from=await mark();
  await request(3);
  if(!await seen("\\[browser-event\\] test-units ",10000,from))throw Error("The test hook did not report the player's units");
  const units=await grab("\\[browser-event\\] test-units total=(\\d+) visible=(\\d+)",from);
  if(Number(units[2])<1)throw Error("None of the player's "+units[1]+" units are on screen to select");
  await selectVisibleUnits("units");
  from=await mark();
  await page.keyboard.press("Home");
  await page.waitForTimeout(1000);
  const selected=((await logText()).slice(from).match(/\[browser-event\] centered name=/g)||[]).length;
  if(selected<1)throw Error("Box selection picked none of the "+units[2]+" visible units");
  step("selected",{units:Number(units[1]),visible:Number(units[2]),selected});
  // 4. Centre on the target and order the attack with a normal click; repeat
  //    while units travel, reselecting the ones that have arrived.
  const wonRe="\\[browser-event\\] match-end result=won";
  for(let attempt=1;attempt<=24&&!(await seen(wonRe,1,0));attempt++){
    from=await mark();
    await request(2);
    if(!await seen("\\[browser-event\\] test-target name=",10000,from)){
      // The match can end between the check above and this request (PR #72,
      // run 46210339075: the last building fell just after the 45 s wait);
      // the scenario is over then and the hook no longer answers.
      if(await seen(wonRe,1,0))break;
      throw Error("The test hook did not report the target");
    }
    const shown=await grab("\\[browser-event\\] test-target name=(\\S+) x=(-?\\d+) y=(-?\\d+)",from);
    if(!shown){
      // The building is gone; clear anything the computer still has (for
      // example a unit that was inside a building) so its defeat registers.
      step("target-destroyed",{attempt});
      // Repeat: a crew still leaving the building is in limbo at first and
      // is only removed once it is on the map (run 45834028942: a rifleman
      // left the destroyed power plant after the first clean-up).
      for(let k=0;k<12&&!(await seen(wonRe,1,0));k++){
        await request(1);
        await seen(wonRe,5000,0);
      }
      break;
    }
    const x=Number(shown[2]),y=Number(shown[3]);
    if(attempt>1)await selectVisibleUnits("target");
    await clickGame(x,y,"Attack "+target);
    step("attack-order",{attempt,at:[x,y]});
    if(attempt===1)await screenshot("win-attack");
    if(await seen(wonRe,45000,0))break;
    if(attempt%4===0){from=await mark();await request(1);}
  }
  const text=await logText();
  const sold=text.match(new RegExp("\\[browser-event\\] sold name="+target+" house="+aiHouse));
  if(sold)throw Error("The computer sold its last "+target+" instead of losing it to the player");
  if(!new RegExp(wonRe).test(text))throw Error("The match was not won: "+JSON.stringify(steps.steps.slice(-6)));
  const killed=text.match(new RegExp("\\[browser-event\\] killed name="+target+" house="+aiHouse+" by=(\\S+)"));
  if(!killed||killed[1]!==playerHouse)throw Error("The last building was not destroyed by the player: "+(killed?killed[0]:"no kill event"));
  step("won",{target,killedBy:killed[1]});
}

async function main(){
  let browser,page;
  try{
    await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
    browser=await browserType.launch(launchOptions);
    // STOCK_SCENARIO_VIEWPORT=WxH and STOCK_SCENARIO_DPR (optional) size the
    // page, e.g. to keep every pixel of the HD layer (ADR-0006) in the
    // screenshots.
    const [vw,vh]=(process.env.STOCK_SCENARIO_VIEWPORT||"1100x980").split("x").map(Number);
    const dpr=Number(process.env.STOCK_SCENARIO_DPR||1);
    page=await browser.newPage({viewport:{width:vw,height:vh},deviceScaleFactor:dpr});
    page.on("console",msg=>{consoleLines.push(...msg.text().split(/\r?\n/));});
    page.on("pageerror",err=>audit.pageErrors.push(String(err.stack||err)));
    // M6: leaving during a match asks first (shell.html beforeunload). Tests
    // that reload accept the prompt; the input test stays on the page.
    audit.dialogs=[];
    page.on("dialog",dialog=>{
      audit.dialogs.push(dialog.type());
      if(dialog.type()==="beforeunload"&&!stayOnPage)dialog.accept().catch(()=>{});
      else dialog.dismiss().catch(()=>{});
    });
    // Record the stack of any uncaught error (WebAssembly traps included).
    await page.addInitScript(()=>{
      window.addEventListener("error",e=>{
        if(e.error&&e.error.stack)console.log("[browser-error] "+e.error.stack.replace(/\n/g," | "));
      });
    });
    const winMode=process.env.STOCK_SCENARIO_WIN==="1";
    // Init scripts run in order on every navigation; each appends its args.
    const testArgs=[];
    // M7a2: the computer's attacks and fire are held (hook request 7) in every test
    // whose subject is not the computer: the player's build, saves, input,
    // settings and the soak. Only the matches that must end (ai-match,
    // ai-matrix) see it attack; win-match strips it with request 1. With the
    // tuned [AI] its first wave can come within three game minutes, which
    // destroyed the player's yard mid-build in WebKit (run 47048951365).
    const holdFireMode=!winMode&&process.env.STOCK_SCENARIO_REQUIRE_END!=="1";
    const fireProbe=holdFireMode&&process.env.STOCK_SCENARIO_FIRE_PROBE==="1";
    if(winMode||cadenceMode||holdFireMode)testArgs.push("--browser-test-hooks");
    // M7a2: a fixed skirmish seed (STOCK_SCENARIO_SEED, 1-65535) so a match
    // can be replayed; the engine logs the seed of every match either way.
    const seed=process.env.STOCK_SCENARIO_SEED;
    if(seed){
      if(!/^\d+$/.test(seed)||+seed<1||+seed>65535)throw Error("STOCK_SCENARIO_SEED must be 1-65535: "+seed);
      testArgs.push("--seed="+seed);
    }
    // M7a2: the computer players' difficulty (easy, normal or hard).
    const difficulty=process.env.STOCK_SCENARIO_DIFFICULTY;
    if(difficulty){
      if(!["easy","normal","hard"].includes(difficulty))throw Error("STOCK_SCENARIO_DIFFICULTY must be easy, normal or hard: "+difficulty);
      testArgs.push("--difficulty="+difficulty);
    }
    if(testArgs.length)await page.addInitScript(args=>{window.WCTestArgs=(window.WCTestArgs||[]).concat(args);},testArgs);
    await page.goto("http://127.0.0.1:"+server.address().port+"/"+pagePath,
      {waitUntil:"domcontentloaded",timeout:90000});
    await page.waitForFunction(()=>document.body.dataset.runtime==="ready",null,{timeout:90000});
    async function screenshot(name){
      const filename="stock-scenario-"+name+".png";
      await page.screenshot({path:path.join(root,filename)});
      audit.screenshots.push(filename);
    }
    await screenshot("launcher");
    if(settingsMode)await configureSettings(page,screenshot);
    if(fullTreeMode)await setTechTree(page,true);
    await page.locator("#play-stock").click();
    await page.waitForFunction(()=>document.getElementById("log").textContent.includes("[browser-game] menu.enter"),
      null,{timeout:45000});
    await screenshot("menu");
    const canvas=page.locator("#canvas");
    // The page hides the system cursor over the game (CSS cursor: none), so
    // the engine's own cursor must show: moving it over the menu backdrop,
    // away from any button, must change the picture.
    {
      const box=await canvas.boundingBox();
      await page.mouse.move(box.x+box.width*0.06,box.y+box.height*0.75);
      await page.waitForTimeout(600);
      const here=await canvas.screenshot();
      await page.mouse.move(box.x+box.width*0.12,box.y+box.height*0.80);
      await page.waitForTimeout(600);
      if(here.equals(await canvas.screenshot()))throw Error("The game cursor is not drawn (moving the mouse did not change the canvas)");
    }
    // STOCK_SCENARIO_FULLSCREEN=1: Alt+Enter puts the game frame in full
    // screen (shell.html); the canvas must fill the viewport at the game's
    // aspect ratio and every click below must land on its game pixel. The
    // key the page tells players to use: in Chrome and Edge, F12 is a
    // browser shortcut, so its key press does not allow full screen (headless
    // Chromium has no DevTools shortcut, so F12 passed here while it did
    // nothing for players). The engine must not see the Enter (the clicks
    // below would then start from the wrong menu).
    const fullscreen=process.env.STOCK_SCENARIO_FULLSCREEN==="1";
    if(fullscreen){
      await canvas.focus();
      await page.keyboard.press("Alt+Enter");
      await page.waitForFunction(()=>(document.fullscreenElement||document.webkitFullscreenElement)?.id==="game-frame",
        null,{timeout:5000});
      await page.waitForTimeout(500);
      const geo=await page.evaluate(()=>{const r=document.getElementById("canvas").getBoundingClientRect();
        return {vw:innerWidth,vh:innerHeight,x:r.left,y:r.top,w:r.width,h:r.height,cw:canvas.width,ch:canvas.height};});
      audit.fullscreen=geo;
      const fill=Math.max(geo.w/geo.vw,geo.h/geo.vh);
      if(fill<0.99)throw Error("Full screen canvas does not fill the viewport: "+JSON.stringify(geo));
      if(Math.abs(geo.w/geo.h-geo.cw/geo.ch)>0.01)throw Error("Full screen canvas is distorted: "+JSON.stringify(geo));
      if(Math.abs(geo.x+geo.w/2-geo.vw/2)>1||Math.abs(geo.y+geo.h/2-geo.vh/2)>1)throw Error("Full screen canvas is not centred: "+JSON.stringify(geo));
      await screenshot("fullscreen-menu");
    }
    async function skirmishDialog(){
      const text=await page.evaluate(()=>document.getElementById("log").textContent);
      const all=[...text.matchAll(/\[browser-event\] skirmish-dialog ok=(\d+),(\d+),(\d+),(\d+) cancel=\S+ maps=(\d+),(\d+),(\d+),(\d+) row=(\d+)/g)];
      if(!all.length)return {ok:{x:126,y:359},maps:{x:152,y:79.25},row:17.5};
      const m=all[all.length-1].slice(1).map(Number);
      return {ok:{x:m[0]+m[2]/2,y:m[1]+m[3]/2},maps:{x:m[4],y:m[5]},row:m[8]};
    }
    async function clickGame(x,y,label,button="left"){
      const box=await canvas.boundingBox();
      if(!box)throw Error("Stock canvas has no visible bounds");
      const marker=await page.evaluate(()=>document.getElementById("log").textContent.length);
      await canvas.click({position:{x:x/640*box.width,y:y/400*box.height},button});
      await page.waitForFunction(m=>/\[browser-input\] mouse-down x=(-?\d+) y=(-?\d+)/.test(
        document.getElementById("log").textContent.slice(m)),marker,{timeout:5000});
      const log=await page.evaluate(m=>document.getElementById("log").textContent.slice(m),marker);
      const observed=log.match(/\[browser-input\] mouse-down x=(-?\d+) y=(-?\d+)/)?.slice(1).map(Number)||null;
      audit.input.push({label,target:[x,y],observed});
      if(fullscreen&&(!observed||Math.abs(observed[0]-x)>2||Math.abs(observed[1]-y)>2))
        throw Error("Full screen click "+label+" landed at "+observed+", not "+[x,y]);
    }
    // NEWMENU (defines.h): Multiplayer center y=119, not the Intro row y=151.
    // Select_MPlayer_Game uses the Skirmish row; nulldlg OK center y=359.
    await clickGame(320,119,"Multiplayer");
    await page.waitForFunction(()=>document.getElementById("log").textContent.includes("[browser-game] menu.choice"),
      null,{timeout:12000});
    await page.waitForTimeout(400);
    await screenshot("multiplayer");
    await clickGame(320,91,"Skirmish");
    await page.waitForTimeout(2000);
    await screenshot("scenario-dialog");
    // The first pack intentionally contains no SCM scenario. This click
    // tests the real scenario dialog and records missing input/asset data.
    // M3: pick a map by its row in the skirmish dialog's list (rows are
    // ordered by scenario number: SCM94EA, SCM95EA, SCM96EA, ...).
    // The browser build's skirmish dialog reports where its controls are
    // ([browser-event] skirmish-dialog, browser/engine/ui_style.cpp); the
    // stock positions are the fallback.
    const dialog=await skirmishDialog();
    const mapRow=Number(process.env.STOCK_SCENARIO_MAP_ROW||0);
    if(mapRow>0){
      await clickGame(dialog.maps.x+40,Math.round(dialog.maps.y+(mapRow+0.5)*dialog.row),"Select map row "+mapRow);
      await page.waitForTimeout(800);
      await screenshot("map-selected");
    }
    const confirmAt=Date.now();
    await clickGame(dialog.ok.x,dialog.ok.y,"Scenario dialog OK");
    page.waitForFunction(()=>document.getElementById("log").textContent.includes("[browser-game] scenario.loaded="),
      null,{timeout:60000}).then(()=>{audit.timeToMatchStartMs=Date.now()-confirmAt;},()=>{});
    await page.waitForTimeout(7000);
    await screenshot("after-confirm");
    // Phase 7 gate: the battlefield must actually be drawn (terrain plus
    // units/resources), not just loaded. Thresholds come from good runs. A
    // start slot at the map edge leaves much of the view outside the map:
    // run 45551864057 drew a correct battlefield at 8.1% non-black from cell
    // 31,8, so the floor was 5%; PR #74's run 46222797834 drew a correct
    // battlefield from the same cell at 4.3% (the base vehicle had not yet
    // moved, so less was revealed). A battlefield that is not drawn (the
    // phase 7 failures: no terrain, units as black shadow) is near 0% and
    // fails the units check too, so the floor is now 2%; the object check
    // still requires units.
    await page.evaluate(()=>{window.WCWatchdog.maxStallMs=0;});
    await page.waitForTimeout(3000);
    const field=await battlefieldStats(page,await canvas.screenshot(),false);
    audit.battlefield=field;
    audit.matchStallMs=await page.evaluate(()=>window.WCWatchdog.maxStallMs);
    if(field.nonBlackShare<0.02)throw Error("Battlefield is mostly black: "+JSON.stringify(field));
    if(field.objectShare<0.002)throw Error("No units or resources visible on the battlefield: "+JSON.stringify(field));
    if(audit.matchStallMs>1000)throw Error("Main-thread stall after match start: "+audit.matchStallMs+"ms");

    // Phase 8: deploy the MCV with real input, as a player would.
    const logText=()=>page.evaluate(()=>document.getElementById("log").textContent);
    audit.map=((await logText()).match(/\[browser-event\] scenario-start name=(\S+)/)||[])[1]||null;
    const expectedMap=process.env.STOCK_SCENARIO_EXPECT_MAP;
    if(expectedMap&&audit.map!==expectedMap)throw Error("Expected map "+expectedMap+" but "+audit.map+" started");
    const playerHouse=((await logText()).match(/\[browser-event\] unit name=\S+ house=(\S+)/)||[])[1];
    if(!playerHouse)throw Error("No player units were reported at match start");
    audit.playerHouse=playerHouse;
    // Hold fire (test hook request 7) before the deploy: a slow deploy must
    // not give the computer time to attack the player's MCV or yard.
    // STOCK_SCENARIO_FIRE_PROBE=1 switches it on with request 8 instead: a
    // computer rifleman starts firing at the player, hold fire comes on
    // before the launch frame, and no projectile may leave.
    if(holdFireMode){
      const since=(await logText()).length;
      const res=await page.evaluate(r=>Module._Browser_Test_Request(r),fireProbe?8:7);
      if(res!==1)throw Error("Hold-fire request was refused ("+res+")");
      if(fireProbe){
        // Up to five attempts of a few frames each (test_hooks.cpp).
        await page.waitForFunction(m=>/\[browser-test\] fire-probe result=/.test(document.getElementById("log").textContent.slice(m)),
          since,{timeout:60000});
        const t=(await logText()).slice(since);
        const starts=(t.match(/\[browser-test\] fire-probe start .*/g)||[]).map(x=>x.replace("[browser-test] fire-probe start ",""));
        const end=t.match(/\[browser-test\] fire-probe result=(\S+)(.*)/);
        audit.fireProbe={starts,result:end[1],detail:end[2].trim(),
          inconclusive:(t.match(/\[browser-test\] fire-probe attempt=.*/g)||[]),
          spared:(t.match(/\[browser-test\] hold-fire spared how=launch .*/g)||[])};
        if(audit.fireProbe.inconclusive.length)console.log("Fire probe attempts:\n"+audit.fireProbe.inconclusive.join("\n"));
        if(end[1]!=="stopped")throw Error("Fire probe: "+end[0]);
        if(!audit.fireProbe.spared.length)throw Error("Fire probe stopped with no `hold-fire spared how=launch` line");
        console.log("Fire probe: "+starts[starts.length-1]+"; "+end[0].replace("[browser-test] ",""));
      }
      await page.waitForFunction(m=>document.getElementById("log").textContent.slice(m).includes("[browser-test] hold-fire on"),
        since,{timeout:15000});
    }
    // KeyBase (H, options.cpp) selects the player's MCV and centres on it;
    // Center_Map applies next frame, so then press Home (KeyHome1) for the
    // settled screen position of the selection ([browser-event] centered).
    async function centreOnMcv(){
      await page.keyboard.press("h");
      await page.waitForTimeout(1000);
      const before=(await logText()).length;
      await page.keyboard.press("Home");
      await page.waitForFunction(m=>/\[browser-event\] centered name=MCV x=-?\d+ y=-?\d+/.test(
        document.getElementById("log").textContent.slice(m)),before,{timeout:5000});
      const c=(await logText()).slice(before).match(/\[browser-event\] centered name=MCV x=(-?\d+) y=(-?\d+) cell=(\d+),(\d+)/);
      return [Number(c[1]),Number(c[2]),Number(c[3]),Number(c[4])];
    }
    const deployedRe=new RegExp("\\[browser-event\\] deployed name=MCV into=FACT house="+playerHouse+"\\b");
    // With right-click orders (settings test) the move and deploy orders are
    // right clicks; selecting stays a left click or a key.
    const orderButton=settingsMode?"right":"left";
    // The first try is where the MCV starts, as a player would. The starting
    // units spawn around it and often block the yard's footprint
    // (Try_To_Deploy, unit.cpp); then the MCV drives to a site the engine
    // will accept, chosen from the map's own terrain (deploy-sites.js).
    // Until 2026-12 the retries were fixed moves towards the map centre. From
    // Long Valley's edge start slots they all ended on the central crystal
    // field or the pond's beach, so once the spawn was crowded the deploy
    // could not succeed (CI runs 46286630001, 46438932431, 46544308889).
    audit.deployAttempts=[];
    // A deploy can finish late: the MCV turns to face south-west first, and
    // a unit standing on the footprint delays it until it moves. PR #82's
    // win-match (run 46663610040) deployed after the 12 s window, and the
    // next try then found a construction yard where it looked for the MCV.
    const deployedLate=async()=>deployedRe.test(await logText());
    async function tryDeploy(x,y,cx,cy,site){
      const before=(await logText()).length;
      await clickGame(x,y,"Deploy MCV",orderButton);
      const ok=await page.waitForFunction(re=>new RegExp(re).test(document.getElementById("log").textContent),
        deployedRe.source,{timeout:20000}).then(()=>true,()=>false);
      const attempt={site,at:[x,y],cell:[cx,cy],deployed:ok};
      // The engine names each footprint cell that stopped the deploy
      // (unit.cpp Try_To_Deploy); none means the click gave no deploy order.
      if(!ok)attempt.blocked=[...(await logText()).slice(before).matchAll(
        /\[browser-event\] deploy-blocked name=MCV cell=(\d+,\d+) reason=(\w+) by=(\S+) land=(-?\d+)/g)]
        .map(m=>m[1]+":"+m[2]+(m[3]!=="-"?"("+m[3]+")":"")+":land"+m[4]);
      audit.deployAttempts.push(attempt);
      return ok;
    }
    // Deploying needs a stationary MCV (Try_To_Deploy: no NavCom), so after
    // each move wait until it reports the same cell twice in a row. A site
    // outside the view (clicks stay inside 10-470 x 24-390) is reached in
    // hops: click towards it at the view's edge, then again from there.
    async function driveMcvTo(site){
      let [x,y,cx,cy]=await centreOnMcv();
      for(let hop=0;hop<3&&(cx!==site[0]||cy!==site[1]);hop++){
        const tx=x+(site[0]-cx)*24,ty=y+(site[1]-cy)*24;
        const inView=tx>=10&&tx<=470&&ty>=24&&ty<=390;
        await clickGame(Math.min(470,Math.max(10,tx)),Math.min(390,Math.max(24,ty)),inView?"Move MCV":"Move MCV towards site",orderButton);
        let last="";
        for(let t=0;t<12;t++){
          await page.waitForTimeout(2500);
          [x,y,cx,cy]=await centreOnMcv();
          if(last===cx+","+cy)break;
          last=cx+","+cy;
        }
        if(inView)break;
      }
      return [x,y,cx,cy];
    }
    const [mcvX,mcvY,spawnX,spawnY]=await centreOnMcv();
    let deployed=await tryDeploy(mcvX,mcvY,spawnX,spawnY,"spawn");
    if(!deployed){
      const source=deploySites.scenarioFile(audit.map);
      if(!source)throw Error("No scenario source for map "+audit.map+", so no deploy sites can be chosen");
      const model=deploySites.loadMap(source);
      audit.deploySites=deploySites.deploySites(model,[spawnX,spawnY]);
      for(const site of audit.deploySites){
        if(await deployedLate()){deployed=true;audit.deployAttempts.push({late:true});break;}
        let drove;
        try{drove=await driveMcvTo(site);}
        catch(error){
          if(!await deployedLate())throw error;
          deployed=true;audit.deployAttempts.push({late:true});break;
        }
        const [x,y,cx,cy]=drove;
        if(cx!==site[0]||cy!==site[1]){
          // Stopped short: deploy there only if that spot is statically clear.
          const blocks=deploySites.footprintBlocks(model,[cx,cy]);
          if(blocks.length){
            audit.deployAttempts.push({site,cell:[cx,cy],deployed:false,skipped:"stopped on "+blocks.join(" ")});
            continue;
          }
        }
        if((deployed=await tryDeploy(x,y,cx,cy,site)))break;
      }
    }
    if(!deployed&&await deployedLate()){deployed=true;audit.deployAttempts.push({late:true});}
    if(!deployed)throw Error("The MCV could not be deployed: "+JSON.stringify({attempts:audit.deployAttempts,sites:audit.deploySites||[]}));
    await page.waitForTimeout(4000);
    await screenshot("deployed");
    const sidebar=await sidebarStats(page,await canvas.screenshot());
    audit.sidebar=sidebar;
    if(sidebar.nonBlackShare<0.25)throw Error("Sidebar did not appear after deploying: "+JSON.stringify(sidebar));
    if(sidebar.cameoSlotsDrawn<2)throw Error("Sidebar shows no buildable cameos: "+JSON.stringify(sidebar));
    // The hooks must be off unless this test asked for them (the win test,
    // or the controlled unload of STOCK_SCENARIO_UNLOAD_CADENCE).
    const hooksOn=(await logText()).includes("[browser-test] test hooks enabled");
    const hooksWanted=winMode||cadenceMode||holdFireMode;
    if(hooksOn!==hooksWanted)throw Error("Test hooks are "+(hooksOn?"on":"off")+" but this test "+(hooksWanted?"needs":"does not use")+" them");
    // M7 (ADR-0008 decision 7): RULES.INI applied with no errors, and every
    // value the engine read back matches the file in the pack.
    audit.rules=checkRules(await logText());
    // M6 soak (STOCK_SCENARIO_SOAK=1): engine memory every 30 s from the
    // start of the match to its end or the end of the observation, whichever
    // comes first. M4 budget: heap growth over a 10-minute match <= 5%.
    const soak=process.env.STOCK_SCENARIO_SOAK==="1";
    const soakSamples=[];let soakTimer=null,soakDone=false;
    const soakStart=Date.now();
    const soakSample=async()=>{
      if(soakDone)return;
      try{
        const x=await page.evaluate(t0=>({seconds:Math.round((Date.now()-t0)/1000),
          wasmBytes:(window.Module&&window.Module.HEAPU8&&window.Module.HEAPU8.length)||null,
          jsHeapBytes:(performance.memory&&performance.memory.usedJSHeapSize)||null,
          maxStallMs:window.WCWatchdog.maxStallMs,
          ended:/\[browser-event\] match-end /.test(document.getElementById("log").textContent)}),soakStart);
        if(x.ended)soakDone=true;else soakSamples.push(x);
      }catch(e){}
    };
    if(soak){await page.evaluate(()=>{window.WCWatchdog.maxStallMs=0;});await soakSample();soakTimer=setInterval(soakSample,30000);if(soakTimer.unref)soakTimer.unref();}
    if(settingsMode)await settingsMatch(page,{clickGame,screenshot,logText,playerHouse,canvas});
    else if(process.env.STOCK_SCENARIO_SAVE==="1")await saveMatch(page,{clickGame,screenshot,logText,playerHouse,canvas});
    else if(process.env.STOCK_SCENARIO_INPUT==="1")await inputMatch(page,{clickGame,screenshot,logText,playerHouse,canvas});
    else if(process.env.STOCK_SCENARIO_SKIP_GAMEPLAY!=="1")await playMatch(page,{clickGame,screenshot,logText,playerHouse,canvas});
    if(winMode)await winMatch(page,{clickGame,screenshot,logText,playerHouse,canvas});
    // M5: sound plays after the first click. The page wraps every Web Audio
    // context the engine's OpenAL creates (shell.html, WCAudio); by now the
    // match has played effects and COMMS lines.
    audit.audio=await page.evaluate(()=>window.WCAudio?{...window.WCAudio.stats,
      states:window.WCAudio.contexts.map(c=>c.state)}:null);
    if(process.env.STOCK_SCENARIO_REQUIRE_AUDIO==="1"){
      const a=audit.audio;
      if(!a||!a.contexts||!a.running||a.sourcesStarted<1||a.secondsQueued<=0)
        throw Error("No sound played after the first click: "+JSON.stringify(a));
    }
    // M3: let the match run with no further player input and record what the
    // computer players do (STOCK_SCENARIO_OBSERVE_MINUTES, default off).
    const observe=Number(process.env.STOCK_SCENARIO_OBSERVE_MINUTES||0);
    const ended=()=>page.evaluate(()=>/\[browser-event\] match-end result=(\w+)/.exec(document.getElementById("log").textContent));
    const observeStart=Date.now();
    for(let m=1;m<=observe&&!(await ended());m++){
      for(let s=0;s<12&&!(await ended());s++)await page.waitForTimeout(5000);
      if(!(await ended())&&(m%5===0||m===observe))await screenshot("observe-"+m+"m");
    }
    if(observe){
      // How long the unattended match took (polled every 5 s); M7a's gate and
      // the balance harness read this rather than the job's wall time.
      const e=await ended();
      audit.observed={minutes:Math.round((Date.now()-observeStart)/6000)/10,ended:!!e,result:e?e[1]:null};
      console.log("Observed: "+(e?"match ended ("+e[1]+") after ":"no match end within ")+audit.observed.minutes+" minutes");
      // M7a2: the seed and the computer's attack decisions (house.cpp
      // AI_Attack): wave=1 sent units to hunt, wave=0 only shuffled them.
      const text=await logText();
      const seedLine=/\[browser-event\] seed value=(\d+) source=(\w+)/.exec(text);
      audit.observed.seed=seedLine?{value:+seedLine[1],source:seedLine[2]}:null;
      audit.observed.difficulty=((/\[browser-event\] computer-difficulty value=(\w+)/.exec(text))||[])[1]||null;
      const attacks=[...text.matchAll(/\[browser-event\] ai-attack house=(\S+) frame=(\d+) wave=(\d) forced=\d hunters=(\d+) next=(\d+)/g)]
        // Only skirmish players (Multi1-6): the neutral and special houses
        // also run AI_Attack, with nothing to send.
        .filter(m=>/^Multi\d$/.test(m[1])&&m[1]!==playerHouse).map(m=>({frame:+m[2],wave:+m[3],hunters:+m[4],next:+m[5]}));
      audit.observed.attacks={checks:attacks.length,waves:attacks.filter(a=>a.wave).length,
        firstWaveFrame:(attacks.find(a=>a.wave)||{}).frame??null,
        maxHunters:Math.max(0,...attacks.map(a=>a.hunters))};
      console.log("Seed: "+JSON.stringify(audit.observed.seed)+"; computer difficulty: "+audit.observed.difficulty+"; computer attacks: "+JSON.stringify(audit.observed.attacks));
    }
    if(soak){
      clearInterval(soakTimer);
      await soakSample();
      soakDone=true;
      const base=soakSamples.find(x=>x.seconds>=60)||soakSamples[0],last=soakSamples[soakSamples.length-1];
      const minutes=last?last.seconds/60:0;
      const growth=base&&last&&base.wasmBytes?(last.wasmBytes-base.wasmBytes)/base.wasmBytes:null;
      audit.soak={matchMinutes:Math.round(minutes*10)/10,samples:soakSamples,heapGrowth:growth,
        jsHeapGrowth:base&&last&&base.jsHeapBytes?(last.jsHeapBytes-base.jsHeapBytes)/base.jsHeapBytes:null,
        maxStallMs:last&&last.maxStallMs,matchEnded:!!(await ended())};
      const pct=x=>x===null?"n/a":(x*100).toFixed(1)+"%";
      console.log("Soak: "+audit.soak.matchMinutes+" minutes of match; engine heap "+(base&&base.wasmBytes)+" -> "+
        (last&&last.wasmBytes)+" bytes ("+pct(growth)+", budget 5%); JS heap "+pct(audit.soak.jsHeapGrowth)+
        "; longest stall "+audit.soak.maxStallMs+" ms");
      if(minutes<10)throw Error("The soak needs 10 minutes of match; it covered "+audit.soak.matchMinutes);
      if(growth===null)throw Error("No heap samples were taken");
      if(growth>0.05)throw Error("Heap grew "+(growth*100).toFixed(1)+"% over the match (budget 5%)");
    }
    // ADR-0008 decision 8: the fixture's owner change shows in each
    // faction's build list after the match starts and after a save loads.
    if(rulesFixture){
      // consoleLines spans the reload in the save flow; the DOM log does not.
      audit.rules.buildLists=checkFixtureBuildLists(consoleLines.join("\n"));
      console.log("Rules fixture build lists:",JSON.stringify(audit.rules.buildLists));
    }
    const end=await ended();
    if(observe&&process.env.STOCK_SCENARIO_REQUIRE_END==="1"){
      if(!end)throw Error("The match did not end within "+observe+" minutes");
      // The computer player must have played: built a base, harvested and
      // fought (guarded engine events; the human player idles).
      const text=await logText();
      const others=re=>[...text.matchAll(re)].filter(m=>m[1]!==playerHouse&&m[1]!=="none").length;
      const ai={placed:others(/\[browser-event\] placed name=\S+ house=(\S+)/g),
        harvestUnloads:others(/\[browser-event\] harvest-unload house=(\S+)/g),
        // ADR-0010: the free Crystal Cart follows a harvester and unloads too.
        cartUnloads:others(/\[browser-event\] harvest-unload house=(\S+) value=\d+ unit=TCAR/g),
        kills:others(/\[browser-event\] killed name=\S+ house=\S+ by=(\S+)/g)};
      audit.computerPlayer=ai;
      if(ai.placed<3||ai.harvestUnloads<1||ai.kills<1)
        throw Error("The computer player did not build, harvest and attack: "+JSON.stringify(ai));
      if(ai.cartUnloads<1)
        throw Error("The computer player's Crystal Carts never unloaded: "+JSON.stringify(ai));
      // A cart unloads 1.4 times as fast: two of every seven load levels
      // move a second step (building.cpp Mission_Harvest). Counted in raw
      // load steps per bail, which silo space does not cap. The exact
      // cadence of a full load is checked under control in stock-scenario.
      const bails=[...text.matchAll(/\[browser-event\] refinery-bail house=(\S+) unit=(\S+) id=-?\d+ steps=(\d+) left=\d+/g)]
        .filter(m=>m[1]!==playerHouse);
      // A harvester never moves more than one step a bail. It can move none:
      // one that waited by a busy refinery out of radio contact (unit.cpp
      // FINDHOME) may have been emptied by a cart, and then docks empty.
      ai.bailSteps={
        cartDouble:bails.filter(m=>m[2]==="TCAR"&&m[3]==="2").length,
        cart:bails.filter(m=>m[2]==="TCAR").length,
        harvesterMulti:bails.filter(m=>m[2]==="HARV"&&Number(m[3])>1).length,
        harvesterEmpty:bails.filter(m=>m[2]==="HARV"&&m[3]==="0").length,
        harvester:bails.filter(m=>m[2]==="HARV").length};
      if(!ai.bailSteps.cartDouble)throw Error("No Crystal Cart bail moved two load steps: "+JSON.stringify(ai.bailSteps));
      if(ai.bailSteps.harvesterMulti)throw Error("A harvester bail moved more than one load step: "+JSON.stringify(ai.bailSteps));
    }
    if(end){
      // The end-of-match score screen (score.cpp Multi_Score_Presentation)
      // waits for a click, then the game returns to the main menu.
      audit.matchEnd={result:end[1]};
      if(winMode&&end[1]!=="won")throw Error("Expected a win but the match ended: "+end[1]);
      for(let t=1;t<=12;t++){
        await page.waitForTimeout(5000);
        if(t%3===0)await screenshot("score-"+t*5+"s");
      }
      const score=await battlefieldStats(page,await canvas.screenshot(),true);
      audit.matchEnd.scoreScreen=score;
      if(score.nonBlackShare<0.25)throw Error("End-of-match score screen is not drawn: "+JSON.stringify(score));
      if(/Error - out of memory/.test(await logText()))throw Error("End-of-match screen failed: out of memory");
      // After the score screen the game returns to the skirmish setup dialog
      // (Do_Lose/Do_Win set GameActive=false); OK starts a fresh match.
      const starts=async()=>(await logText()).split("[browser-event] scenario-start").length;
      const before=await starts();
      await clickGame(320,200,"Dismiss score screen");
      await page.waitForTimeout(5000);
      await screenshot("restart-dialog");
      const again=await skirmishDialog();
      await clickGame(again.ok.x,again.ok.y,"Restart: scenario dialog OK");
      await page.waitForFunction(n=>document.getElementById("log").textContent.split("[browser-event] scenario-start").length>n,
        before,{timeout:60000});
      audit.matchEnd.restarted=true;
      await page.waitForTimeout(5000);
      await screenshot("after-match");
    }
  }catch(error){
    audit.error=String(error.stack||error);
    if(page){try{
      await page.screenshot({path:path.join(root,"stock-scenario-error.png")});
      audit.screenshots.push("stock-scenario-error.png");
    }catch(e){}}
    audit.status="error";
    if(process.env.STOCK_SCENARIO_REPORT_ONLY!=="1")process.exitCode=1;
  }finally{
    // DOM log is authoritative: parse one chronological stream exactly once.
    let lines=consoleLines;
    if(page){try{
      lines=priorLogLines.concat((await page.locator("#log").textContent()).split(/\r?\n/))
        .concat(consoleLines.filter(l=>l.startsWith("[browser-error]")));
      if(audit.screenshots.length===0){
        const filename="stock-scenario-failure.png";
        await page.screenshot({path:path.join(root,filename)});
        audit.screenshots.push(filename);
      }
    }catch(e){audit.captureError=String(e);}}
    fs.mkdirSync(root,{recursive:true});
    fs.writeFileSync(path.join(root,"stock-scenario-log.txt"),lines.join("\n")+"\n");
    audit.misses=[];audit.fatal=null; audit.lastGameLines=[];audit.lastEventLines=[];audit.stage="startup";
    for(const line of lines)parse(line);
    // Per-house activity, from the guarded engine events.
    audit.houses={};
    const house=h=>audit.houses[h]||(audit.houses[h]={placed:[],produced:{},harvestUnloads:0,harvested:0,unloadsByUnit:{},killed:0,kills:0,deployed:0});
    for(const line of lines){
      let m;
      if((m=line.match(/\[browser-event\] placed name=(\S+) house=(\S+)/)))house(m[2]).placed.push(m[1]);
      else if((m=line.match(/\[browser-event\] produced name=(\S+) house=(\S+)/))){const p=house(m[2]).produced;p[m[1]]=(p[m[1]]||0)+1;}
      else if((m=line.match(/\[browser-event\] harvest-unload house=(\S+) value=(\d+)(?: unit=(\S+))?/))){
        const h=house(m[1]);
        h.harvestUnloads++;
        h.harvested+=Number(m[2]);
        if(m[3])h.unloadsByUnit[m[3]]=(h.unloadsByUnit[m[3]]||0)+1;
      }
      else if((m=line.match(/\[browser-event\] killed name=\S+ house=(\S+) by=(\S+)/))){house(m[1]).killed++;if(m[2]!=="none")house(m[2]).kills++;}
      else if((m=line.match(/\[browser-event\] deployed name=\S+ into=\S+ house=(\S+)/)))house(m[1]).deployed++;
    }
    // Classification is contract-driven. Unknown requests stay unclassified
    // (and fail strict mode); do not silently call them optional.
    const requirements=JSON.parse(fs.readFileSync(path.resolve(__dirname,
      "../../game/content/pack/requirements.json"),"utf8"));
    const stages=new Map(requirements.files.map(entry=>[
      entry.name.toUpperCase(),entry.requiredFor]));
    // Documented engine probes for optional data (requirements.json
    // optionalPatterns, each with its reason and code reference).
    const optionalPatterns=(requirements.optionalPatterns||[]).map(p=>new RegExp(p.pattern,"i"));
    for(const miss of audit.misses){
      const name=path.basename(miss.name.replace(/\\/g,"/")).toUpperCase();
      const stage=stages.get(name)||(optionalPatterns.some(re=>re.test(name))?"optional":undefined);
      miss.requiredFor=stage||"unclassified";
      if(stage==="optional")audit.optionalMisses.push(miss);
      else if(stage)audit.requiredMisses.push(miss);
      else audit.unclassifiedMisses.push(miss);
    }
    // M5 exit gate: no wireframe placeholder may be drawn. PROVENANCE.json
    // names the generator of every archive member.
    try{
      const prov=JSON.parse(fs.readFileSync(path.join(root,"data","PROVENANCE.json"),"utf8"));
      const source=new Map();
      for(const members of Object.values(prov.members||{}))
        for(const [name,info] of Object.entries(members))source.set(name.toUpperCase(),info.generator);
      for(const name of audit.drawn){
        const gen=source.get(name.toUpperCase())||"unknown";
        (audit.drawnBySource[gen]=audit.drawnBySource[gen]||[]).push(name);
        if(/wireframes\.js$/.test(gen))audit.wireframeDrawn.push(name);
        // HD gate: a drawn file whose HD sheet is in the pack must have been
        // drawn from that sheet at least once.
        const sheet=name.toUpperCase().replace(/\.(SHP|TEM)$/,".HD2");
        const seen=[...audit.hdDrawn,...audit.hdOffscreen].map(x=>x.toUpperCase());
        if(sheet!==name.toUpperCase()&&source.has(sheet)&&!seen.includes(name.toUpperCase()))
          audit.hdMissing.push(name);
      }
    }catch(e){audit.drawnBySource.error=[String(e.message)];}
    const reached=audit.lastGameLines.some(x=>x.includes("scenario.request="));
    if(reached)audit.pathDecision="Skirmish (scenario.request observed)";
    if(!audit.error)audit.status=reached?"scenario-request":"blocked-before-scenario";
    if(process.env.STOCK_SCENARIO_REPORT_ONLY!=="1"&&
        (!audit.lastGameLines.some(x=>x.includes("scenario.loaded="))||
          audit.requiredMisses.length||audit.unclassifiedMisses.length||
          (process.env.STOCK_SCENARIO_ALLOW_WIREFRAMES!=="1"&&audit.wireframeDrawn.length)||
          (process.env.STOCK_SCENARIO_ALLOW_NO_HD!=="1"&&(audit.hdMissing.length||audit.hdRejected.length))||
          audit.fatal||audit.pageErrors.length||audit.error)){
      audit.error=audit.error||("Scenario probe failed: stage="+audit.stage+
        " fatal="+audit.fatal+" pageErrors="+audit.pageErrors.length+
        (audit.wireframeDrawn.length?" wireframes drawn="+audit.wireframeDrawn.join(","):"")+
        (audit.hdMissing.length?" drawn without their HD sheet="+audit.hdMissing.join(","):"")+
        (audit.hdRejected.length?" HD sheets rejected="+audit.hdRejected.join("; "):""));
      audit.status="error";
      process.exitCode=1;
    }
    fs.mkdirSync(root,{recursive:true});
    fs.writeFileSync(report,JSON.stringify(audit,null,2)+"\n");
    if(page)await page.close();
    if(browser)await browser.close();
    if(server.listening)await new Promise(resolve=>server.close(resolve));
  }
  if(audit.map)console.log("Map:",audit.map);
  console.log("Stock scenario audit:",audit.status,"stage:",audit.stage,"misses:",audit.misses.length,
    "required:",audit.requiredMisses.length,"unclassified:",audit.unclassifiedMisses.length,
    "optional:",audit.optionalMisses.length);
  // Put the failure and progress in the job log itself; the artifact is not
  // always reachable from where the log is read.
  console.log("Drawn files by source:",JSON.stringify(audit.drawnBySource));
  console.log("Drawn from HD sheets:",audit.hdDrawn.join(" ")||"none",
    audit.hdOffscreen.length?"(also drawn off screen: "+audit.hdOffscreen.join(" ")+")":"");
  if(audit.audio!==undefined)console.log("Audio:",JSON.stringify(audit.audio));
  if(audit.error)console.log("Error:",audit.error);
  if(audit.gameplay)console.log("Gameplay steps:",JSON.stringify(audit.gameplay.steps));
  if(audit.error){
    // The last game events explain most failures (destroyed buildings,
    // production state, harvests); print them with the error.
    const recent=audit.lastEventLines.filter(l=>!/\] credits /.test(l)).slice(-25);
    console.log("Recent events:\n"+recent.join("\n"));
  }
  if(audit.deployAttempts)console.log("Deploy attempts:",JSON.stringify(audit.deployAttempts));
  if(audit.houses)console.log("Houses:",JSON.stringify(audit.houses));
  if(audit.matchEnd)console.log("Match end:",JSON.stringify(audit.matchEnd));
  if(audit.computerPlayer)console.log("Computer player:",JSON.stringify(audit.computerPlayer));
  if(audit.win)console.log("Win steps:",JSON.stringify(audit.win.steps));
}
main().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
