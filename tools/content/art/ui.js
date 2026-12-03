"use strict";
// M5 command interface art (original, CC0): the hi-res sidebar, its
// buttons, power gauge, build clock, status tags, top tabs, radar housing and
// the placement grid. Design brief: docs/milestones/UI-command-interface.md
// (riveted gunmetal plates, bevels lit from the top left, recessed slots).
// The engine draws the text on top of these (tab captions, credits).
//
// Slot contracts, from the engine's draw code (hi-res, 640x400):
//   HSIDE1/HSIDE2  160x120, frame 0, drawn at (480,158) and (480,276)
//                  (sidebar.cpp:805-806); cameo columns at x 496 and 566,
//                  rows from y 180, 64x48 each; power gauge at x 480-495.
//   HREPAIR/HSELL/HMAP  50x18 at (484|537|590,160) (sidebar.cpp:347-363);
//                  frame 0 off, 1 on, 2 disabled (shapebtn.cpp:130-142).
//   HSTRIPUP/HSTRIPDN  32x24, frames 0 up, 1 pressed, 2 disabled.
//   HSTRIP         64x48 filler behind an empty column, frame = column
//                  (sidebar.cpp:1815).
//   HCLOCK         64x48; frame 0 busy lock, then stage+1 up to STEP_COUNT 108
//                  (sidebar.cpp:2019, factory.h:117). Index 3 (GREEN) is
//                  drawn translucent (ClockCols, sidebar.cpp:1322).
//   HPIPS          pips 0 empty, 1 full, 2 primary tag, 3 READY, 4 HOLD,
//                  5-7 coloured pips (defines.h PipEnum).
//   HPWRBAR        16x100: 0/1 empty top/bottom, then green, yellow, red
//                  top/bottom pairs (power.cpp:208-262).
//   HPOWER         drain marker, drawn at the drain level (power.cpp:277).
//   HTABS          160x16 at (0,0) and the right edge; 0 up, 1 pressed
//                  (tab.cpp:111-162).
//   HRADAR.GDI/.NOD 160x136, 42 frames: 0 closed, opening to 22 (open),
//                  closing to 41 (radar.h:135-136).
//   TRANS.ICN      placement grid icons 0 (allowed) and 2 (blocked)
//                  (cell.cpp:1120-1122).
const {rampIndex}=require("./palette.js");
const {encodeIconset}=require("../encode-iconset.js");

const S=i=>rampIndex("steel",i);
const frame=(w,h,fill=0)=>({width:w,height:h,pixels:new Array(w*h).fill(fill)});
function rect(f,x0,y0,w,h,c){for(let y=Math.max(0,y0);y<Math.min(f.height,y0+h);y++)for(let x=Math.max(0,x0);x<Math.min(f.width,x0+w);x++)f.pixels[y*f.width+x]=typeof c==="function"?c(x,y):c;}
// Raised (or sunken) bevelled plate.
function plate(f,x,y,w,h,{face=9,sunk=false,edge=2}={}){
  rect(f,x,y,w,h,S(face));
  const hi=S(Math.max(2,face-5)),lo=S(Math.min(15,face+5));
  for(let i=0;i<edge;i++){
    rect(f,x+i,y+i,w-2*i,1,sunk?lo:hi);rect(f,x+i,y+i,1,h-2*i,sunk?lo:hi);
    rect(f,x+i,y+h-1-i,w-2*i,1,sunk?hi:lo);rect(f,x+w-1-i,y+i,1,h-2*i,sunk?hi:lo);
  }
}
function rivet(f,x,y){rect(f,x,y,2,2,S(4));rect(f,x+1,y+1,1,1,S(14));}
// Faint brushed texture on a plate face.
function brush(f,x0,y0,w,h,face){
  for(let y=y0;y<y0+h;y++)for(let x=x0;x<x0+w;x++)if(((x*7+y*13)%23)===0)f.pixels[y*f.width+x]=S(face+1);
}
// 3x5 pixel font for the few status words.
const GLYPHS={A:"010101111101101",D:"110101101101110",E:"111100110100111",H:"101101111101101",
  I:"111010010010111",L:"100100100100111",O:"111101101101111",P:"110101110100100",R:"110101110101101",
  Y:"101101010010010",N:"10011101101110011001",M:"1000111011101011000110001",S:"111100111001111",C:"111100100100111",G:"111100101101111",
  B:"110101110101110",F:"111100110100100",K:"101101110101101",T:"111010010010010",U:"101101101101111",V:"101101101101010",
  W:"1000110001101011101110001",Q:"010101101110011",
  "0":"111101101101111","1":"010110010010111","2":"111001111100111","3":"111001111001111","4":"101101111001001",
  "5":"111100111001111","6":"111100111101111","7":"111001010010010","8":"111101111101111","9":"111101111001111",
  "+":"000010111010000","-":"000000111000000"};
// Lightning bolt for the power badge on structure cameos (3x5).
const BOLT="011010111010100",BOLT_W=3;
function bolt(f,x,y,c){for(let i=0;i<BOLT.length;i++)if(BOLT[i]==="1")rect(f,x+i%3,y+Math.floor(i/3),1,1,c);}
// Width in pixels of a word set in the 3x5 font (4 px advance).
const textWidth=str=>[...str].reduce((w,ch)=>w+(GLYPHS[ch]?glyphWidth(GLYPHS[ch]):3)+1,0)-1;
// Glyphs are 3 wide except where the string says otherwise (N, M, W are
// 4-5 wide: a 3-wide N or M reads as a block).
const glyphWidth=g=>g.length/5;
function text(f,str,x,y,c,shadow){
  for(const ch of str){const g=GLYPHS[ch];const w=g?glyphWidth(g):3;if(g){for(let i=0;i<g.length;i++)if(g[i]==="1"){
    const px=x+i%w,py=y+Math.floor(i/w);
    if(shadow!==undefined)rect(f,px+1,py+1,1,1,shadow);
    rect(f,px,py,1,1,c);}}x+=w+1;}
}
const accent=i=>rampIndex("crystal",i);   // teal trim (the brief's glow accent)

// Hi-res power gauge: PowY = RadY + RadHeight + 26 - 4 = 176, to the bottom
// of the screen (power.cpp:132-140, radar.cpp:128-131).
const GAUGE_TOP=176,GAUGE_HEIGHT=224;
function sidebarPanel(top){
  const f=frame(160,120);
  plate(f,0,0,160,120,{face:10,edge:1});
  brush(f,1,1,158,118,10);
  // Power gauge channel on the left (x 0-15).
  plate(f,0,0,16,120,{face:13,sunk:true,edge:1});
  // Recessed cameo columns.
  const y0=top?22:0,y1=top?120:96;
  for(const x of [16,86])plate(f,x-1,y0-1,66,y1-y0+(top?1:2),{face:14,sunk:true,edge:1});
  if(top)rect(f,16,20,144,1,accent(2));
  if(!top){plate(f,16,98,144,22,{face:11,edge:1});rect(f,16,97,144,1,accent(2));}
  for(const [x,y] of [[2,2],[156,2],[2,116],[156,116],[81,top?24:2],[81,top?116:94]])rivet(f,x,y);
  // Leave the power gauge (x 480-495, y 176-399; power.cpp:132-140) see-
  // through: the sidebar redraws these panels without redrawing the gauge
  // (sidebar.cpp:767-806), so opaque pixels here erased it.
  rect(f,0,top?GAUGE_TOP-158:0,16,top?120-(GAUGE_TOP-158):120,0);
  return [f];
}
function button(icon,{w=50,h=18}={}){
  const frames=[];
  for(const state of ["up","down","off"]){
    const f=frame(w,h);
    plate(f,0,0,w,h,{face:state==="down"?11:8,sunk:state==="down"});
    const c=state==="off"?S(12):state==="down"?accent(1):S(1);
    icon(f,state==="down"?1:0,c,state);
    frames.push(f);
  }
  return frames;
}
// Pictograms for the Repair, Sell and radar map buttons: 13-row pixel masks
// ('#' ink, '+' a dithered trail drawn every other pixel), centred on the
// plate. The engine draws these buttons outside the HD layer's windows, so
// they stay 1x and are drawn pixel by pixel. A raised button casts a
// one-pixel shadow so the light ink lifts off the plate. (Owner playtest,
// 2026-12-02: the earlier hook, ring and grid did not read as repair, sell
// and radar.)
function maskIcon(rows){
  const w=rows[0].length,h=rows.length;
  return (f,o,c,state)=>{
    const x0=Math.floor((f.width-w)/2)+o,y0=Math.floor((f.height-h)/2)+o;
    const ink=(dx,dy,colour)=>{for(let y=0;y<h;y++)for(let x=0;x<w;x++){const m=rows[y][x];
      if(m==="#"||(m==="+"&&(x+y)%2===0))rect(f,x0+x+dx,y0+y+dy,1,1,colour);}};
    if(state==="up")ink(1,1,S(14));
    ink(0,0,c);
  };
}
// An open-end wrench, head up and to the right, its jaw opening along the
// handle, and a ring spanner end at the bottom left.
const wrench=maskIcon([
  ".......##....",
  "......###..#.",
  "......##..##.",
  "......###.###",
  ".......######",
  "......######.",
  ".....####....",
  "....###......",
  "...###.......",
  ".####........",
  "##..#........",
  "#...#........",
  ".###.........",
]);
// A bold dollar sign: what selling a structure brings back.
const coin=maskIcon([
  "....#....",
  "....#....",
  "..#####..",
  ".##.#.##.",
  ".##.#....",
  ".##.#....",
  "..#####..",
  "....#.##.",
  "....#.##.",
  ".##.#.##.",
  "..#####..",
  "....#....",
  "....#....",
]);
// A radar scope: the screen's rim, its centre, the sweep line with a fading
// trail behind it, and one contact.
const grid=maskIcon([
  "....#####....",
  "..##...+.##..",
  ".##....+++##.",
  ".#.....++#.#.",
  "#......+#...#",
  "#......#....#",
  "#.....#.....#",
  "#...........#",
  "#..##.......#",
  ".#.##......#.",
  ".##.......##.",
  "..##.....##..",
  "....#####....",
]);
function arrow(up,W=32,H=24){
  const frames=[];
  for(const state of ["up","down","off"]){
    const f=frame(W,H);
    plate(f,0,0,W,H,{face:state==="down"?11:8,sunk:state==="down"});
    const c=state==="off"?S(12):state==="down"?accent(1):S(1),o=state==="down"?1:0;
    const n=Math.min(6,Math.floor(H/3)),top=Math.floor((H-n)/2);
    for(let i=0;i<n;i++){const y=up?top+i:top+n-1-i;rect(f,W/2-i-1+o,y+o,2*i+2,1,c);}
    frames.push(f);
  }
  return frames;
}
// Music play and stop buttons of the audio dialog (sounddlg.cpp:157-172,
// hi-res BTN-PLH and BTN-STH; ShapeButtonClass frames up / pressed /
// disabled): a play triangle and a stop square, centred on the plate.
const play=(f,o,c)=>{const h=8,top=Math.floor((f.height-h)/2),left=Math.floor(f.width/2)-3;
  for(let i=0;i<h;i++){const w=Math.min(i,h-1-i)+1;rect(f,left+o,top+i+o,w,1,c);}};
const stop=(f,o,c)=>{rect(f,Math.floor(f.width/2)-4+o,Math.floor(f.height/2)-4+o,8,8,c);};
// The minus and plus buttons at each end of a free-standing slider
// (slider.cpp:69-70: minus 6 px left of the slider, plus 2 px right; the
// audio, video and controls sliders are 10 px high in hi-res).
function sliderEnd(plus,W=5,H=10){
  return ["up","down","off"].map(state=>{
    const f=frame(W,H);
    rect(f,0,0,W,H,S(state==="down"?11:8));
    rect(f,0,0,W,1,S(state==="down"?13:3));rect(f,0,H-1,W,1,S(state==="down"?3:13));
    const c=state==="off"?S(12):state==="down"?accent(1):S(1),mid=Math.floor(H/2)-1;
    rect(f,0,mid,W,2,c);
    if(plus)rect(f,Math.floor(W/2),mid-2,1,6,c);
    return f;
  });
}
// An empty build slot: a sunken plate with diagonal hatching, so it reads
// as "nothing here" and not as a picture still loading.
function stripFiller(){
  return [0,1].map(()=>{const f=frame(64,48);plate(f,0,0,64,48,{face:13,sunk:true,edge:1});
    rect(f,2,2,60,44,(x,y)=>((x+y)%8)<3?S(14):S(13));
    rivet(f,3,3);rivet(f,59,3);rivet(f,3,43);rivet(f,59,43);return f;});
}
// Build clock: the unbuilt part is a translucent wedge (index 3) that sweeps
// clockwise from twelve o'clock as the build completes.
function clock(scale=1){
  // The sidebar draws frame zero over other items while production is busy.
  // Keep the ghost index local to the badge surround so names and artwork
  // stay legible. The rest of the badge uses opaque palette indices.
  const busy=frame(64*scale,48*scale);
  const fill=(x,y,w,h,c)=>rect(busy,x*scale,y*scale,w*scale,h*scale,c);
  fill(49,25,14,13,3);
  fill(50,26,12,11,S(15));
  fill(54,27,4,1,S(2));
  fill(53,28,1,3,S(2));
  fill(58,28,1,3,S(2));
  fill(52,31,8,5,S(5));
  fill(55,32,2,2,S(15));
  if(scale>1)rect(busy,52*scale,31*scale,8*scale,1,S(2));

  const frames=[busy];
  const steps=108;
  for(let i=1;i<=steps+1;i++){
    const f=frame(64*scale,48*scale);
    const done=(i-1)/steps;
    // Preserve the name strip and the top-right power badge.
    for(let y=1*scale;y<38*scale;y++)for(let x=1*scale;x<63*scale;x++){
      if(y<11*scale&&x>=39*scale)continue;
      const dx=x+0.5-f.width/2,dy=y+0.5-19*scale;
      let turn=Math.atan2(dx,-dy)/(2*Math.PI);
      if(turn<0)turn+=1;
      if(turn<done)continue;
      const phase=turn-done;
      const edge=done>0&&phase<0.25&&Math.sin(phase*2*Math.PI)*Math.hypot(dx,dy)<1;
      f.pixels[y*f.width+x]=edge?S(5):3;
    }
    frames.push(f);
  }
  return frames;
}
function pips(scale=1){
  const W=28,H=8,out=[];
  const pip=(fill)=>{const f=frame(W,H);rect(f,0,0,4,4,S(14));if(fill)rect(f,1,1,2,2,fill);return f;};
  out.push(pip(0),pip(accent(1)));
  const tag=(word,c)=>{const f=frame(W,H);const w=textWidth(word)+4;const x=Math.floor((W-w)/2);
    plate(f,x,0,w,7,{face:13,edge:1});text(f,word,x+2,1,c);return f;};
  // READY and HOLD sit over the cameo picture (sidebar.cpp:2019-2050): a
  // solid coloured plate with dark letters and a dark rim reads over any
  // art, where light letters on a dark plate got lost.
  const banner=(word,face,rim)=>{const f=frame(W,H);const w=textWidth(word)+6;const x=Math.floor((W-w)/2);
    rect(f,x,0,w,8,rim);rect(f,x+1,1,w-2,6,face);
    text(f,word,x+3,1,rampIndex("dark",15));return f;};
  out.push(tag("PRI",S(1)),banner("READY",accent(1),rampIndex("dark",14)),banner("HOLD",rampIndex("fire",3),rampIndex("dark",14)));
  out.push(pip(rampIndex("fire",2)),pip(rampIndex("sand",0)),pip(rampIndex("fire",8)));
  if(scale===1)return out;
  return out.map((base,i)=>{
    const f=frame(W*scale,H*scale);
    for(let y=0;y<f.height;y++)for(let x=0;x<f.width;x++){
      const X=Math.floor(x/scale),Y=Math.floor(y/scale);
      f.pixels[y*f.width+x]=base.pixels[Y*W+X];
    }
    if(i===3||i===4){
      const word=i===3?"READY":"HOLD",w=textWidth(word)+6,x=Math.floor((W-w)/2);
      // Cut the corners and light the top edge at a single HD pixel.
      for(const X of [x*scale,(x+w)*scale-1]){
        rect(f,X,0,1,1,0);
        rect(f,X,f.height-1,1,1,0);
      }
      rect(f,x*scale+1,scale-1,w*scale-2,1,i===3?accent(0):rampIndex("fire",2));
    }
    return f;
  });
}
function productionFrames(scale){
  return {"HCLOCK.SHP":clock(scale),"HPIPS.SHP":pips(scale)};
}
// The engine draws each pair at PowY and PowY+100 (power.cpp:208-262), so a
// frame must be GAUGE_HEIGHT-100 tall for the pair to reach the bottom.
function powerBar(){
  const out=[];
  const H=GAUGE_HEIGHT-100;
  const half=(fill,bottom)=>{const f=frame(16,H);plate(f,0,0,16,H,{face:13,sunk:true,edge:1});
    for(let y=bottom?2:4;y<H;y+=5)rect(f,2,y,3,1,S(11));
    if(fill!==null)for(let y=0;y<H;y++){const t=(y%5)===4;rect(f,5,y,8,1,t?fill+2:fill);}
    return f;};
  out.push(half(null,false),half(null,true));
  for(const [ramp,shade] of [["grass",2],["sand",0],["fire",8]]){
    const c=rampIndex(ramp,shade);out.push(half(c,false),half(c,true));
  }
  return out;
}
function drainMarker(){
  const f=frame(16,8);
  for(let i=0;i<4;i++)rect(f,0,3-i,4+i*3,1+i*2>8?8:1,0);
  for(let y=0;y<8;y++){const w=Math.max(0,8-Math.abs(y-3.5)*2);rect(f,0,y,Math.round(w),1,rampIndex("fire",1));}
  rect(f,8,3,8,2,S(1));
  return [f];
}
function tabs(){
  return ["up","down"].map(state=>{const f=frame(160,16);
    plate(f,0,0,160,16,{face:state==="down"?11:9,sunk:state==="down"});
    rect(f,3,13,154,1,accent(2));rivet(f,3,3);rivet(f,155,3);return f;});
}
// Radar housing: an armoured frame with shutters that open (0-22) and close
// (22-41). With no radar building in the M5 roster it normally stays shut.
// The minimum roster has no radar building, so in a skirmish the housing
// stays shut and fills the top of the sidebar. The closed shutters carry an
// emblem (a radar scope in a diamond) and a RADAR OFFLINE plaque, so a new
// player reads the panel as a radar that is off rather than a blank plate.
// Each half of the artwork slides away with its own shutter.
function radarShutters(){
  const f=frame(160,143);
  for(const side of [0,1]){
    const x=side?80:6;
    plate(f,x,8,74,120,{face:10,edge:1});
    for(let y=14;y<124;y+=8)rect(f,x+3,y,68,1,S(12));
  }
  // Hazard band along the foot of both shutters.
  for(let x=8;x<152;x++)for(let y=116;y<122;y++)f.pixels[y*160+x]=((x+y)>>2)%2?rampIndex("fire",3):S(14);
  // Emblem: a diamond with a radar scope (rings and a sweep), centred on
  // the seam.
  const cx=80,cy=54,R=30;
  for(let y=cy-R-2;y<=cy+R+2;y++)for(let x=cx-R-2;x<=cx+R+2;x++){
    const d=Math.abs(x+0.5-cx)+Math.abs(y+0.5-cy);
    if(d<=R+2)f.pixels[y*160+x]=d>R?S(15):d>R-2?accent(2):S(13);
  }
  for(const r of [8,15,22]){
    for(let a=0;a<360;a+=1){const t=a*Math.PI/180,x=Math.round(cx+Math.cos(t)*r*0.9),y=Math.round(cy+Math.sin(t)*r*0.9);
      if(Math.abs(x+0.5-cx)+Math.abs(y+0.5-cy)<R-3)f.pixels[y*160+x]=accent(4);}
  }
  for(let k=0;k<20;k++){const x=Math.round(cx+k*0.7),y=Math.round(cy-k*0.7);f.pixels[y*160+x]=accent(1);}
  rect(f,cx-1,cy-1,2,2,accent(0));
  // Plaque.
  // One word either side of the seam, so the split falls between them.
  const w1=textWidth("RADAR"),w2=textWidth("OFFLINE"),py0=cy+R+8;
  plate(f,cx-4-w1-5,py0,w1+w2+18,11,{face:14,sunk:true,edge:1});
  text(f,"RADAR",cx-4-w1,py0+3,rampIndex("fire",3));
  text(f,"OFFLINE",cx+4,py0+3,rampIndex("fire",3));
  // The seam between the shutters.
  rect(f,79,8,2,120,S(15));
  return f;
}
function radar(){
  const frames=[];
  const art=radarShutters();
  for(let i=0;i<=41;i++){
    const open=i<=22?i/22:(41-i)/19;
    // 143 rows: from RadY+1 (15) down to the sidebar panel at 158.
    const f=frame(160,143);
    plate(f,0,0,160,143,{face:9,edge:2});
    brush(f,2,2,156,139,9);
    plate(f,6,6,148,124,{face:14,sunk:true,edge:2});
    const gap=Math.round(open*60);
    // Two shutters slide apart from the middle, each carrying its half of
    // the artwork (the left half moves left, the right half right).
    for(const side of [0,1]){
      const w=Math.max(0,74-gap);
      if(!w)continue;
      for(let y=8;y<128;y++)for(let k=0;k<w;k++){
        const to=side?154-w+k:6+k,from=side?80+k:6+gap+k;
        f.pixels[y*160+to]=art.pixels[y*160+from];
      }
    }
    if(open>=1)rect(f,8,8,144,120,0);   // fully open: the engine draws the map here
    for(const [x,y] of [[3,3],[155,3],[3,139],[155,139]])rivet(f,x,y);
    frames.push(f);
  }
  return frames;
}
// Placement grid: hatched cells, light for allowed and red for blocked.
function placementGrid(){
  const icon=(c)=>Array.from({length:576},(_,k)=>{const x=k%24,y=Math.floor(k/24);
    return (x===0||y===0||x===23||y===23||((x+y)%6===0))?c:0;});
  return encodeIconset({icons:[icon(rampIndex("crystal",1)),icon(S(8)),icon(rampIndex("fire",8))]});
}

// Dialog decorations (OPTIONS.SHP, goptions.cpp:570, defines.h
// OptionControlType): pairs of left/right corner emblems, slider thumbs and
// arrows, 32 frames.
function options(){
  const out=[];
  for(let i=0;i<32;i++){
    const f=frame(24,24);
    if(i===18||i===19){plate(f,6,4,12,16,{face:7});rect(f,11,6,2,12,accent(1));}
    else if(i>=24&&i<28){const up=i<26;plate(f,2,2,20,20,{face:(i%2)?11:8,sunk:(i%2)===1});
      for(let k=0;k<5;k++)rect(f,12-k-1,up?8+k:15-k,2*k+2,1,S(1));}
    else{
      const right=i%2===1;
      // An L-shaped steel bracket with a teal inlay, mirrored for the right.
      for(let y=0;y<24;y++)for(let x=0;x<24;x++){
        const X=right?23-x:x;
        if((X<5&&y<20)||(y<5&&X<20))f.pixels[y*24+x]=(X===0||y===0)?S(3):(X===4||y===4)?S(14):S(9);
        if((X===2&&y>2&&y<17)||(y===2&&X>2&&X<17))f.pixels[y*24+x]=accent(1);
      }
      rivet(f,right?19:3,19);rivet(f,right?3:19,3);
    }
    out.push(f);
  }
  return out;
}
// Dialog fill texture (BTEXTURE.SHP, tiled by CC_Texture_Fill, dialog.cpp:
// 148): frame 0 menus, 1 in game. Dark brushed steel.
function texture(){
  return [0,1].map(k=>{const f=frame(32,32);
    for(let y=0;y<32;y++)for(let x=0;x<32;x++)f.pixels[y*32+x]=S(((x*3+y*7+k)%17===0)?12:13+((y>>3)&1&k));
    return f;});
}
// Title screen (HTITLE.PCX, 640x400, behind the main menu): rendered units
// either side of the menu and the wordmark along the bottom.
function title(){
  const W=640,H=400,px=new Array(W*H);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const v=11+Math.round(y/H*4)+(((x*7+y*13)%29===0)?1:0);
    px[y*W+x]=S(Math.min(15,v));
  }
  const {render,frameHeading}=require("./render.js");const m=require("./models.js");
  const stamp=(parts,cx,cy,scale,k,w,h)=>{const r=render(parts,{width:w,height:h,origin:[w/2,h/2+10],heading:frameHeading(k),scale,groundShadow:false});
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const v=r[y*w+x];if(v&&v!==4){const X=cx-w/2+x,Y=cy-h/2+y;if(X>=0&&Y>=0&&X<W&&Y<H)px[Y*W+X]=v;}}};
  stamp(m.tankBody().concat(m.tankTurret()),85,150,4.2,28,160,160);
  stamp(m.harvester(0),85,265,3.0,30,140,110);
  stamp(m.constructionYard(),555,150,1.5,2,150,120);
  stamp(m.jeepBody().concat(m.jeepTurret()),555,262,4.0,4,140,110);
  // Wordmark: 5x7 block letters, scaled 5x, with a drop shadow.
  const F={W:"10001100011000110101101011101110001",O:"01110100011000110001100011000101110",
    R:"11110100011000111110101001001010001",L:"10000100001000010000100001000011111",
    D:"11110100011000110001100011000111110","-":"00000000000000111110000000000000000",
    C:"01111100001000010000100001000001111",N:"10001110011010110101100111000110001",
    Q:"01110100011000110001101011001001101",U:"10001100011000110001100011000101110",
    E:"11111100001000011110100001000011111"};
  const word="WORLD-CONQUER",sc=5,adv=6*sc,x0=Math.round((W-word.length*adv+sc)/2),y0=330;
  [...word].forEach((ch,i)=>{const g=F[ch];for(let k=0;k<35;k++)if(g[k]==="1"){
    const gx=x0+i*adv+(k%5)*sc,gy=y0+Math.floor(k/5)*sc;
    for(let y=0;y<sc;y++)for(let x=0;x<sc;x++)px[(gy+y+3)*W+gx+x+3]=S(15);
    for(let y=0;y<sc;y++)for(let x=0;x<sc;x++)px[(gy+y)*W+gx+x]=(y===0||x===0)?accent(0):accent(1+(y===sc-1?1:0));}});
  return {width:W,height:H,pixels:px};
}
function encodePCXImage({width,height,pixels},colors){
  const head=Buffer.alloc(128);
  head[0]=10;head[1]=5;head[2]=1;head[3]=8;
  head.writeUInt16LE(width-1,8);head.writeUInt16LE(height-1,10);
  head.writeUInt16LE(width,12);head.writeUInt16LE(height,14);
  head[65]=1;head.writeUInt16LE(width+(width&1),66);head.writeUInt16LE(1,68);
  const bytes=[];
  for(let y=0;y<height;y++){
    const row=pixels.slice(y*width,(y+1)*width);if(width&1)row.push(0);
    for(let i=0;i<row.length;){
      let n=1;while(i+n<row.length&&row[i+n]===row[i]&&n<63)n++;
      if(n>1||row[i]>=192)bytes.push(0xC0|n,row[i]);else bytes.push(row[i]);
      i+=n;
    }
  }
  const pal=Buffer.alloc(769);pal[0]=12;
  for(let i=0;i<256;i++)for(let c=0;c<3;c++)pal[1+i*3+c]=colors[i][c];
  return Buffer.concat([head,Buffer.from(bytes),pal]);
}

function files(){
  return {
    "HSIDE1.SHP":sidebarPanel(true),"HSIDE2.SHP":sidebarPanel(false),
    "HREPAIR.SHP":button(wrench),"HSELL.SHP":button(coin),"HMAP.SHP":button(grid),
    "HSTRIPUP.SHP":arrow(true),"HSTRIPDN.SHP":arrow(false),"HSTRIP.SHP":stripFiller(),
    ...productionFrames(1),"HPWRBAR.SHP":powerBar(),"HPOWER.SHP":drainMarker(),
    "HTABS.SHP":tabs(),"HRADAR.GDI":radar(),"HRADAR.NOD":radar(),
    "OPTIONS.SHP":options(),
    // List and slider scroll buttons (expand.cpp:95-99, ShapeButtonClass
    // frames up / pressed / disabled).
    "HBTN-UP.SHP":arrow(true,32,18),"HBTN-DN.SHP":arrow(false,32,18),
    "HBTN-UP2.SHP":arrow(true,32,18),"HBTN-DN2.SHP":arrow(false,32,18),
    // Audio dialog and slider buttons (M6: the dialog audit opens them).
    "BTN-PLH.SHP":button(play,{w:32,h:18}),"BTN-STH.SHP":button(stop,{w:32,h:18}),
    "BTN-PLUS.SHP":sliderEnd(true),"BTN-MINS.SHP":sliderEnd(false),
  };
}
module.exports={files,productionFrames,placementGrid,texture,title,encodePCXImage,text,textWidth,GLYPHS,bolt,BOLT_W};
