"use strict";
// Original M5 roster models (CC0). Units are pixels; model space faces north
// (-y), x east, z up, origin on the ground at the object's centre.
// Materials name palette ramps (art/palette.js); "house" is the remap band.

const M={
  olive:   {ramp:"olive",lo:2,hi:14},
  oliveDk: {ramp:"olive",lo:7,hi:15},
  steel:   {ramp:"steel",lo:2,hi:14,spec:0.25},
  steelDk: {ramp:"steel",lo:8,hi:15},
  track:   {ramp:"dark",lo:4,hi:15},
  house:   {ramp:"house",lo:0,hi:7},
  houseDk: {ramp:"house",lo:2,hi:7},
  glass:   {ramp:"glass",lo:0,hi:5,spec:0.6},
  concrete:{ramp:"rock",lo:1,hi:12},
  concDk:  {ramp:"rock",lo:6,hi:15},
  sand:    {ramp:"sand",lo:0,hi:5},
  earth:   {ramp:"earth",lo:3,hi:14},
  skin:    {ramp:"earth",lo:1,hi:8},
  light:   {ramp:"fire",lo:1,hi:2,glow:true},
  lightOff:{ramp:"fire",lo:9,hi:10,glow:true},
  greenLt: {ramp:"crystal",lo:1,hi:2,glow:true},
  crystal: {ramp:"crystal",lo:0,hi:7,spec:0.8},
  fire:    {ramp:"fire",lo:0,hi:6,glow:true},
  // Flame layers (flame() below): glow materials always take their lo
  // shade, so a flame needs a separate material per colour band.
  flameCore:{ramp:"fire",lo:2,hi:2,glow:true},
  flame:   {ramp:"fire",lo:4,hi:4,glow:true},
  flameTip:{ramp:"fire",lo:6,hi:6,glow:true},
  smoke:   {ramp:"rock",lo:9,hi:14},
  burnt:   {ramp:"dark",lo:6,hi:16},
  uniform: {ramp:"olive",lo:0,hi:9},
  canvas:  {ramp:"sand",lo:2,hi:5},
  canvasSeam:{ramp:"earth",lo:4,hi:10},
  fastener:{ramp:"steel",lo:0,hi:5,spec:0.35},
};

const box=(min,max,mat,extra={})=>({shape:"box",min,max,mat,...extra});
const cyl=(c,r,lo,hi,mat,axis="z",extra={})=>({shape:"cyl",c,r,lo,hi,mat,axis,...extra});
const sphere=(c,r,mat,extra={})=>({shape:"sphere",c,r,mat,...extra});
// The same parts shifted by [dx,dy,dz].
function moved(parts,[dx,dy,dz]){
  const add=v=>[v[0]+dx,v[1]+dy,v[2]+dz];
  return parts.map(p=>{
    const q={...p};
    if(p.min){q.min=add(p.min);q.max=add(p.max);delete q._planes;}
    if(p.c)q.c=add(p.c);
    if(p.at)q.at=add(p.at);
    if(p.shape==="cyl"){const ax=p.axis||"z",o={x:dx,y:dy,z:dz}[ax];q.lo=p.lo+o;q.hi=p.hi+o;}
    if(p.planes)q.planes=p.planes.map(({n,d})=>({n,d:d+n[0]*dx+n[1]*dy+n[2]*dz}));
    if(p.bounds)q.bounds=[add(p.bounds[0]),add(p.bounds[1])];
    return q;
  });
}
// A flame on a surface at (x,y,z): an orange body, a yellow core on the side
// the camera sees, a red tongue above and, from size 1 up, a smoke puff
// drifting east. One glow colour would draw as a flat white dot.
function flame([x,y,z],size=1,{smoke=true}={}){
  const r=1.1*size,f={noShadow:true};
  const out=[
    sphere([x,y,z+r*0.6],r,M.flame,f),
    sphere([x,y-r*0.1,z+r*1.5],r*0.6,M.flameTip,f),
    sphere([x,y+r*0.45,z+r*0.75],r*0.55,M.flameCore,f),
  ];
  if(smoke&&size>=1)out.push(sphere([x+r*0.9,y-r*0.4,z+r*2.6],r*0.75,M.smoke,f));
  return out;
}
// Arched roof (a quonset hut): a half-cylinder of radius r lying along y
// from y0 to y1 at centre x, on a floor at z0, as a convex prism of n facets
// (so the build-up clip can cut it like a box). roof: where damage decals sit.
function vault(x,y0,y1,z0,r,mat,n=7){
  const planes=[{n:[0,-1,0],d:-y0},{n:[0,1,0],d:y1},{n:[0,0,-1],d:-z0}];
  for(let i=0;i<n;i++){
    const a=Math.PI*(i+0.5)/n,nx=Math.cos(a),nz=Math.sin(a);
    const d=Math.cos(Math.PI/(2*n))*r;
    planes.push({n:[nx,0,nz],d:nx*x+nz*z0+d});
  }
  return {shape:"poly",mat,planes,bounds:[[x-r,y0,z0],[x+r,y1,z0+r]],
    roof:{min:[x-r*0.35,y0+1,z0+r*0.92],max:[x+r*0.35,y1-1,z0+r]}};
}
// Box with a sloped front: the top falls from ztop at y=yBack to zFront at
// y=yFront (yFront < yBack, i.e. the slope faces north).
function slope(min,max,zFront,mat){
  const [x0,y0,z0]=min,[x1,y1,z1]=max;
  // Plane through (y0,zFront) and (y1,z1): normal (0, -(z1-zFront), (y1-y0)) normalised.
  const ny=-(z1-zFront),nz=(y1-y0),l=Math.hypot(ny,nz);
  const n=[0,ny/l,nz/l];
  return {shape:"poly",mat,bounds:[min,max],planes:[
    {n:[-1,0,0],d:-x0},{n:[1,0,0],d:x1},{n:[0,-1,0],d:-y0},{n:[0,1,0],d:y1},{n:[0,0,-1],d:-z0},
    {n,d:n[1]*y0+n[2]*zFront}]};
}

// ----- fine detail -----
// Parts marked detail are drawn only at scale 2 and above (HD sheets and
// cameos, render.js); at 1x they would only add noise. ADR-0006.
const D=list=>list.map(p=>({...p,detail:true}));
const HZ={ramp:"fire",lo:2,hi:7};                 // hazard yellow
const CRANE={ramp:"fire",lo:1,hi:7,spec:0.2};
// Hazard stripes along x (dir "x") or y on a flat strip at height z.
function stripes(x0,y0,x1,y1,z,step=2,dir="x"){
  const out=[];let k=0;
  if(dir==="x")for(let x=x0;x<x1-0.01;x+=step,k++)out.push(box([x,y0,z],[Math.min(x1,x+step),y1,z+0.25],k%2?M.track:HZ));
  else for(let y=y0;y<y1-0.01;y+=step,k++)out.push(box([x0,y,z],[x1,Math.min(y1,y+step),z+0.25],k%2?M.track:HZ));
  return out;
}
// Raised seams across a roof (lines along y, every step in x, or along x).
function seams(x0,y0,x1,y1,z,step,dir="y",mat=M.steel){
  const out=[];
  if(dir==="y")for(let x=x0+step;x<x1-0.5;x+=step)out.push(box([x-0.3,y0,z],[x+0.3,y1,z+0.3],mat));
  else for(let y=y0+step;y<y1-0.5;y+=step)out.push(box([x0,y-0.3,z],[x1,y+0.3,z+0.3],mat));
  return out;
}
// A row of n windows on the south face y (the face the camera sees).
function windows(x0,x1,y,z0,z1,n,mat=M.glass){
  const out=[],w=(x1-x0)/n;
  for(let i=0;i<n;i++)out.push(box([x0+i*w+w*0.2,y,z0],[x0+(i+1)*w-w*0.2,y+0.4,z1],mat));
  return out;
}
// Roof vent: a steel box with a dark slot.
const vent=(x,y,z,w=2.4)=>[box([x-w/2,y-w/2,z],[x+w/2,y+w/2,z+1.2],M.steel),box([x-w/2+0.4,y+w/2,z+0.3],[x+w/2-0.4,y+w/2+0.2,z+0.9],M.track)];
// Ladder up a south face from z0 to z1.
function ladder(x,y,z0,z1){
  const out=[box([x-1,y,z0],[x-0.7,y+0.4,z1],M.steelDk),box([x+0.7,y,z0],[x+1,y+0.4,z1],M.steelDk)];
  for(let z=z0+1;z<z1;z+=1.4)out.push(box([x-1,y,z],[x+1,y+0.4,z+0.3],M.steelDk));
  return out;
}

// ----- vehicles -----
// Medium tank (MTNK): wide tracked hull with a round turret and long gun.
function tankBody(){
  const parts=[
    box([-7,-9,0],[-4,9,3],M.track),box([4,-9,0],[7,9,3],M.track),
    slope([-5.5,-8.5,1.5],[5.5,8,5],3,M.olive),
    box([-5.5,5,4.5],[5.5,8,5.5],M.house),
    box([-6.5,-2,3],[-5.5,6,4],M.house),box([5.5,-2,3],[6.5,6,4],M.house),
    // Armoured fender caps and tow eyes sit above the track silhouette.
    ...D([-1,1].flatMap(side=>{
      const x=side*5.9;
      return [
        box([x-0.65,-8,3],[x+0.65,-4.5,3.55],M.olive),
        box([x-0.6,-7.7,3.55],[x+0.6,-7,3.8],M.steelDk),
        // The bright heads sit in darker washers on the fender cap.
        ...[-6.6,-5.1].flatMap(y=>[
          cyl([x,y,0],0.55,3.55,3.75,M.steelDk),
          cyl([x,y,0],0.36,3.75,4,M.fastener),
        ]),
      ];
    })),
    // Fine detail, mostly seen in the HD sheet (ADR-0006): engine grille,
    // exhaust, headlights.
    ...D([0,1,2].map(i=>box([-4,5.5+i*0.9,5.5],[4,5.9+i*0.9,5.8],M.oliveDk))),
    ...D([cyl([4.6,7.2,0],0.55,5,6.6,M.steelDk),
      sphere([-3.8,-8.6,3.1],0.6,M.glass),sphere([3.8,-8.6,3.1],0.6,M.glass)]),
  ];
  // Track links across the top of each track, and road wheel hubs.
  for(let y=-8.4;y<9;y+=1.5)for(const x of [-7,4])parts.push(...D([box([x,y,3],[x+3,y+0.55,3.35],M.steelDk)]));
  for(const y of [-6,-2,2,6])for(const x of [-7.05,7.05])parts.push(...D([cyl([x,y,1.5],0.8,x-0.15,x+0.15,M.steel,"x")]));
  return parts;
}
function tankTurret(){
  return [
    cyl([0,1,0],4.4,5,8,M.olive),
    box([-2.6,-1,8],[2.6,3.5,8.8],M.house),
    cyl([0,-6,6.2],0.9,-9.4,-3,M.steel,"y"),
    cyl([0,-6,6.2],1.1,-10.4,-9.4,M.steelDk,"y"),
    box([-1.2,3,7.5],[1.2,5,9],M.oliveDk),
    // Hatch gasket, hinge and grab bar read against the turret colour.
    ...D([
      box([-1.8,-4.2,5.6],[1.8,-3,7.6],M.oliveDk),
      cyl([1.4,1.65,0],1.25,8.8,9.02,M.track),
      cyl([1.4,1.65,0],1.08,9.02,9.35,M.oliveDk),
      cyl([0,2.72,9.28],0.24,0.62,2.18,M.steel,"x"),
      box([1.05,1.18,9.35],[1.8,1.45,9.6],M.steel),
      box([-2.18,-0.8,8.8],[-0.62,0.42,9.22],M.steelDk),
      box([-2,-0.6,9.22],[-0.8,0.2,9.5],M.glass),
      cyl([-3,3.2,0],0.5,8,8.55,M.steel),
      cyl([-3,3.2,0],0.35,8.55,12.5,M.steelDk),
    ]),
  ];
}
// Light vehicle (JEEP): fast four-wheeler with an open cab and a pintle gun.
function jeepBody(){
  return [
    ...[-1,1].flatMap(side=>[-4.6,4.6].map(y=>
      cyl([side*4.9,y,1.7],1.7,side*4.9-1.25,side*4.9+1.25,M.track,"x"))),
    ...[-4.6,4.6].map(y=>cyl([0,y,1.7],0.55,-4,4,M.steelDk,"x")),
    box([-2.6,-6,1],[2.6,6,2.6],M.oliveDk),
    slope([-3.5,-7,2.3],[3.5,-2,4],2.6,M.olive),
    // Two seats in an open well with a hoop behind them.
    box([-2.8,-2.3,2.6],[2.8,2.8,3.2],M.track),
    ...[-1,1].flatMap(side=>{
      const x=side*1.65;
      return [
        box([x-0.66,-1,3.2],[x+0.66,0.8,4.1],M.steelDk),
        box([x-0.66,0.45,4.1],[x+0.66,1.1,5.1],M.steelDk),
        box([side*2.8-0.48,0.9,3.1],[side*2.8+0.48,1.9,6],M.steel),
      ];
    }),
    box([-3.25,0.9,5.3],[3.25,1.9,6],M.steel),
    box([-2.8,-2.6,4],[2.8,-2,5.4],M.glass),
    box([-3.5,2.8,2.5],[3.5,6.5,4.8],M.house),
    // House-coloured hood panel: the rear deck alone showed the owner only
    // from behind.
    box([-3.2,-6.6,2.55],[3.2,-3,3.25],M.house),
    // Detail: wheel hubs, headlights, bumper, spare wheel, grille.
    ...D([
      ...[[-6.2,-4.6],[-6.2,4.6],[6.2,-4.6],[6.2,4.6]].map(([x,y])=>cyl([x,y,1.7],0.7,x-0.1,x+0.1,M.steel,"x")),
      sphere([-2.6,-7.1,2.6],0.55,M.glass),sphere([2.6,-7.1,2.6],0.55,M.glass),
      box([-4,-7.6,1.2],[4,-7,1.8],M.steelDk),
      cyl([0,7.1,3.4],1.3,6.8,7.6,M.track,"y"),cyl([0,7.1,3.4],0.5,7.6,7.7,M.steel,"y"),
      ...seams(-2,-6.8,2,-4.5,2.75,0.8,"y",M.oliveDk),
      // Canvas inserts and the steering wheel distinguish the open cabin.
      ...[-1.65,1.65].flatMap(x=>[
        box([x-0.49,-0.85,4.1],[x+0.49,0.4,4.32],M.canvas),
        box([x-0.49,0.33,4.32],[x+0.49,0.45,5.03],M.canvas),
      ]),
      cyl([-1.65,-1.8,0],0.6,4.3,4.57,M.track),
      cyl([-1.65,-1.8,0],0.18,4.57,4.66,M.steel),
      // Exposed suspension mounts above the axles.
      ...[-1,1].flatMap(side=>[-4.6,4.6].map(y=>
        cyl([side*3.4,y+0.16,0],0.26,1.7,2.75,M.steel))),
    ]),
  ];
}
function jeepTurret(){
  return [
    cyl([0,2,4],1.6,4,6.6,M.steel),
    cyl([0,-1.5,6],0.6,-5.5,1,M.steelDk,"y"),
    box([-1.4,1.2,6],[1.4,2.8,7.6],M.house),
    ...D([box([-0.5,-1,6.5],[0.5,0,7],M.steel),cyl([-1.8,3,0],0.3,6,10,M.steelDk)]),
  ];
}
// Tiberium cart: six wheels under a low, open hopper and a forward cab.
function tiberiumCart(load=0){
  const parts=[
    box([-3.5,-7,2],[3.5,7,4],M.oliveDk),
    box([-3.7,-1.6,4],[3.7,7,4.8],M.steelDk),
    box([-3.7,-1.6,4.8],[-2.9,7,7],M.house),
    box([2.9,-1.6,4.8],[3.7,7,7],M.house),
    box([-2.9,-1.6,4.8],[2.9,-0.8,7],M.house),
    box([-2.9,6.2,4.8],[2.9,7,7],M.house),
    box([-2.8,-7,4],[2.8,-2,5.1],M.houseDk),
    box([-2.6,-6.6,5.1],[2.6,-2.2,7.3],M.glass),
    box([-2.8,-6.3,7.3],[2.8,-2,7.8],M.house),
  ];
  for(const y of [-5,0,5])for(const side of [-1,1]){
    const lo=side<0?-5.1:3.4,hi=side<0?-3.4:5.1;
    parts.push(cyl([0,y,1.7],1.7,lo,hi,M.track,"x"));
    parts.push(cyl([0,y,1.7],0.75,side<0?lo-0.15:hi,side<0?lo:hi+0.15,M.steel,"x"));
  }
  for(let i=0;i<load*3;i++){
    parts.push(sphere([i%2?1.3:-1.3,0.5+Math.floor(i/2)*1.55,5.3],1.4,M.crystal));
  }
  return parts;
}

// Harvester (HARV): a combine harvester, lifted onto six independent wheels.
// Front to back: a wide header with a turning reel and a cutter bar, the
// feeder house, a raised glass cab, an open grain tank heaped with crystal
// (the unloading auger folded along its left side) and the engine bay.
// Each wheel hangs on its own trailing arm and shock absorber under a body
// that rides high, clear of the ground. stage 0-3 turns the reel; with
// harvesting set, the header throws crystal chips and dust that differ at
// each stage, so the four scoop frames read as motion. House colour: the cab
// roof, the header's side plates and a band round the grain tank.
function harvester(stage=0,harvesting=false){
  const st=stage%4;
  // Six wheels: tyre, hub, trailing arm from the body, shock absorber.
  const WY=[-3.6,1.7,6.6],R=2.1;
  const wheels=[];
  for(const wy of WY)for(const sx of [-1,1]){
    const x0=sx>0?4.7:-6.3,x1=sx>0?6.3:-4.7,arm0=sx>0?3.4:-4.8,arm1=sx>0?4.8:-3.4,dx=sx*4.15;
    wheels.push(
      cyl([0,wy,R],R,x0,x1,M.track,"x"),
      cyl([0,wy,R],0.95,sx>0?x1:x0-0.15,sx>0?x1+0.15:x0,M.steel,"x"),
      box([arm0,wy-0.45,R-0.35],[arm1,wy+0.45,R+0.45],M.steelDk),
      cyl([dx,wy+0.95,0],0.4,R+0.3,4.0,M.steel),
    );
  }
  const parts=[
    ...wheels,
    // Body, riding high (underside at z 3.6, tyres reach 4.2).
    box([-3.5,-5,3.6],[3.5,8.6,6.6],M.olive),
    // Feeder house down to the header.
    box([-1.8,-7.8,1.8],[1.8,-4.8,4.8],M.oliveDk),
    // Header: floor and cutter bar, back wall, house-coloured side plates.
    box([-7,-10.4,0.6],[7,-7.8,1.5],M.steelDk),
    box([-7,-8.4,0.6],[7,-7.8,3.4],{ramp:"olive",lo:0,hi:10}),
    box([-7.4,-10.6,0.6],[-7,-7.8,3.1],M.house),box([7,-10.6,0.6],[7.4,-7.8,3.1],M.house),
    cyl([0,-9.3,3.2],0.4,-7,7,M.steel,"x"),
    // Cab: glass all round under a house-coloured roof.
    box([-2.6,-5,6.6],[2.6,-1.4,10.5],M.glass),
    box([-2.9,-5.3,10.5],[2.9,-1.1,11.2],M.house),
    // Grain tank: walls with a house band, open top heaped with crystal.
    box([-3.7,-0.9,6.6],[3.7,5.8,9.4],M.olive),
    box([-3.75,-0.95,8.3],[3.75,5.85,9.1],M.house),
    box([-3.2,-0.4,8.9],[3.2,5.3,9.5],M.crystal),
    sphere([-1.4,1.6,9.2],1.9,M.crystal),sphere([1.5,3.2,9.1],2,M.crystal),sphere([-0.4,4.4,9],1.5,M.crystal),
    // Unloading auger folded along the left of the tank, spout forward.
    cyl([-4.2,0,9.9],0.55,-1.6,6.8,M.steel,"y"),
    box([-4.75,-2.3,8.9],[-3.65,-1.3,10.4],M.steelDk),
    // Engine bay and exhaust stack.
    box([-3.3,5.8,6.6],[3.3,8.6,8],M.oliveDk),
    cyl([2.3,6.6,0],0.45,8,9.8,M.steelDk),
    // Fine detail (HD sheets and cameos): reel arms, cutter-bar teeth, cab
    // pillars, mirrors and work lights, a beacon, tank ribs, the engine
    // grille, steps up to the cab.
    ...D([
      ...[-6.6,0,6.6].map(x=>box([x-0.2,-9.5,1.4],[x+0.2,-8.4,3.2],M.steelDk)),
      ...[...Array(14).keys()].map(i=>box([-6.7+i*1.03,-10.7,0.8],[-6.3+i*1.03,-10.4,1.1],M.steel)),
      ...[[-2.6,-5],[2.3,-5],[-2.6,-1.7],[2.3,-1.7]].map(([x,y])=>box([x,y,6.6],[x+0.3,y+0.3,10.5],M.oliveDk)),
      box([-3.3,-4.6,9],[-2.7,-4.2,9.8],M.steelDk),box([2.7,-4.6,9],[3.3,-4.2,9.8],M.steelDk),
      sphere([-1.6,-5.3,10.4],0.4,M.glass),sphere([1.6,-5.3,10.4],0.4,M.glass),
      sphere([0,-3.2,11.5],0.45,M.light),
      ...[0.9,2.6,4.3].map(y=>box([-3.8,y,6.8],[3.8,y+0.4,8.3],M.oliveDk)),
      ...[6.9,7.5].map(z=>box([-2.6,8.6,z],[2.6,8.8,z+0.3],M.steelDk)),
      ...[4.2,5.3,6.4].map(z=>box([-3.9,-4.4,z],[-3.5,-3.4,z+0.25],M.steelDk)),
      // Feeder-house linkages and the collars on the folded auger.
      ...[-2.05,2.05].flatMap(x=>[
        cyl([x,0,3.8],0.32,-7.8,-6.2,M.steel,"y"),
        cyl([x,0,3.8],0.49,-6.2,-4.7,M.steelDk,"y"),
      ]),
      ...[0.4,5.7].map(y=>cyl([-4.2,y,9.9],0.68,y-0.23,y+0.23,M.steelDk,"y")),
      box([-1.35,-5.15,7.25],[0.45,-5,7.5],M.track),
    ]),
  ];
  // The reel: four bats round the reel shaft, turned by the stage.
  for(let k=0;k<4;k++){
    const a=k*Math.PI/2+st*Math.PI/8;
    parts.push(cyl([0,-9.3+Math.cos(a)*1.15,3.2+Math.sin(a)*1.15],0.3,-6.8,6.8,M.steel,"x"));
  }
  if(harvesting){
    const f={noShadow:true};
    // Chips thrown up off the reel; dust rolling out low at the header ends.
    for(let k=0;k<3;k++){
      const a=(st+k*1.3)/4*Math.PI,x=-4+((k*5+st*3)%9);
      parts.push(sphere([x,-10.3-Math.sin(a)*0.4,2.2+Math.sin(a)*1.8],0.6,M.greenLt,f));
    }
    parts.push(sphere([-6+st*0.3,-10,1],1+st*0.25,M.sand,f),sphere([6-st*0.3,-10,1],1.75-st*0.25,M.sand,f));
  }
  return parts;
}
// Mobile base vehicle (MCV): long truck carrying a folded construction yard,
// its crane boom laid along the deck and outrigger feet at the corners.
function mcv(){
  return [
    box([-7,-10,0],[-4.5,10,2.8],M.track),box([4.5,-10,0],[7,10,2.8],M.track),
    box([-5.5,-11,2],[5.5,10,4.5],M.oliveDk),
    slope([-5,-11.5,3.5],[5,-6,7.5],4.5,M.olive),
    box([-3.5,-10.4,4.6],[3.5,-8,6.2],M.glass),
    box([-5,-7.5,7.5],[5,-6,8.2],M.house),
    box([-5.5,-5,4.5],[5.5,8.5,8],M.concrete),
    box([-5.8,-4,5.6],[5.8,7.5,6.8],M.house),
    // The deck panel carries the owner's colour (the band along the sides
    // alone read only up close).
    box([-4.5,-4,8],[1,7.5,8.6],M.houseDk),
    // Match the yard's crane, with a broad folded boom and a dark pivot.
    cyl([3.1,6.1,8],1.8,8,10,M.steelDk),
    box([1.9,-4.5,9],[4.5,6.4,10.5],CRANE),
    box([2.4,-5,8.5],[4,-3.9,10],M.steelDk),
    ...[-1,1].flatMap(side=>[-7,7].flatMap(y=>[
      box([side<0?-8.2:5.4,y-1,1],[side<0?-5.4:8.2,y+1,2.4],M.steelDk),
      box([side<0?-8.2:6.6,y-1.3,2.4],[side<0?-6.6:8.2,y+1.3,3.1],CRANE),
    ])),
    // Detail: deck seams, folded wall panels, cab lights, track links.
    ...D([
      // External hoist linkage and roller on the folded boom.
      cyl([4.55,0,9.65],0.4,-2.1,1.15,M.steelDk,"y"),
      cyl([4.55,0,9.65],0.24,1.15,4.65,M.fastener,"y"),
      cyl([0,-4.02,9.7],0.36,1.85,4.58,M.steelDk,"x"),
      // Tie-down plates secure the cargo to the deck.
      ...[-2.75,5.9].flatMap(y=>[
        box([-4.55,y,8.6],[-3.85,y+1.05,8.8],M.steelDk),
        cyl([-4.2,y+0.53,0],0.22,8.8,8.99,M.fastener),
      ]),
      ...seams(-4.5,-4,1,7.5,8.6,2.2,"x",M.concrete),
      ...windows(-5.5,5.5,8.5,5,7.6,3,M.concDk),
      sphere([-4,-11.8,4],0.5,M.glass),sphere([4,-11.8,4],0.5,M.glass),
      sphere([-4.5,-6.5,8.4],0.4,M.light),
      ...[...Array(13).keys()].flatMap(i=>[box([-7,-9.6+i*1.5,2.8],[-4.5,-9.1+i*1.5,3.1],M.steelDk),box([4.5,-9.6+i*1.5,2.8],[7,-9.1+i*1.5,3.1],M.steelDk)]),
    ]),
  ];
}

// ----- structures -----
// Concrete pad helper: a low slab covering the footprint.
const pad=(w,h,mat=M.concDk)=>box([-w/2+1,-h/2+1,0],[w/2-1,h/2-1,1],mat);
// Construction yard (FACT, 3x2): low hall, control cabin, and a tower crane
// (the yard's signature) whose jib swings a full turn while building (busy =
// 0..1 over the active animation). The jib, counterweight and hook turn
// about the mast with yaw, so they keep their shape at every angle.
function constructionYard({busy=0,blink=0}={}){
  const a=busy*Math.PI*2,mx=22,my=10,L=10.5;
  const jib=(x0,x1,z0,z1,mat,w=0.7)=>box([mx+x0,my-w,z0],[mx+x1,my+w,z1],mat,{yaw:a,at:[mx,my,0]});
  const tx=mx+Math.cos(a)*(L-1),ty=my+Math.sin(a)*(L-1);
  return [
    pad(72,48),
    box([-33,-8,1],[8,20,9],M.concrete),
    box([-33,-8,9],[8,-5,10],M.house),
    slope([-31,-12,1],[6,-8,9],1,M.concDk),
    // Roof hatches (where finished sections are lifted out) in a hazard-
    // yellow frame, and building stock on the pad in front of the hall.
    box([-29,-1,9],[3,17,9.6],{ramp:"fire",lo:3,hi:8}),
    box([-28,0,9],[-13.3,16,10.8],M.steelDk),box([-12.7,0,9],[2,16,10.8],M.steelDk),
    ...[0,1,2].map(i=>box([-31+i*0.6,20.6,1+i*1.1],[-17-i*0.6,22.6,2+i*1.1],M.steelDk)),
    box([-14,20.4,1],[-6,22.8,4.2],M.house),box([-4,20.6,1],[3,22.6,2.6],M.concrete),
    box([12,-4,1],[32,20,12],M.olive),
    box([14,-2,12],[30,10,15],M.glass),
    box([12,17,1],[32,20,12],M.house),
    // Crane in hazard yellow, so the yard's signature reads at 1x.
    box([mx-1.4,my-1.4,12],[mx+1.4,my+1.4,21],CRANE),
    box([mx-1.8,my-1.8,21],[mx+1.8,my+1.8,23],M.house),
    jib(-1,L,23,24.4,CRANE,0.9),
    jib(-4.5,-1.5,21.6,23.6,M.concDk,1.1),
    box([tx-1.1,ty-1.1,15],[tx+1.1,ty+1.1,17.2],M.steelDk),
    sphere([-30,-4,11],1.3,blink?M.light:M.lightOff),
    // Detail: roof seams and vents, hall windows and doors, cabin vents,
    // hazard stripes on the pad, crane cable.
    ...D([
      ...seams(-28,0,-13.3,16,10.8,2.4,"x",M.steelDk),...seams(-12.7,0,2,16,10.8,2.4,"x",M.steelDk),
      ...vent(-12,-2,9),...vent(-4,-2,9),
      ...windows(-32,-2,20,4,7,5),
      box([-6,20,1],[2,20.4,7],M.steelDk),
      ...vent(16,13,12),...vent(27,13,12),
      ...windows(13,31,20,6,9,3),
      ...stripes(-33,21,8,23,1,2),
      ...stripes(-35,-22,-33,22,1,2,"y"),
      box([tx-0.2,ty-0.2,17.2],[tx+0.2,ty+0.2,23],M.steel),
      ...[13.5,16,18.5].map(z=>box([mx-1.45,my-1.45,z],[mx+1.45,my+1.45,z+0.5],M.steelDk)),
      // The bolted jib joints and trolley rotate with the crane.
      ...[1,4.5,8].map(x=>jib(x,x+0.55,24.4,24.7,M.steelDk)),
      jib(L-2.1,L-0.45,22.6,23.25,M.steelDk,1.15),
      cyl([tx,ty,0],0.65,16.6,17.45,M.fastener),
    ]),
  ];
}
// Power plant (NUKE, 2x2): two cooling stacks with glowing vents.
function powerPlant({phase=0}={}){
  const glow=[M.light,M.lightOff][phase%2];
  return [
    pad(48,48),
    box([-21,-4,1],[21,20,7],M.concrete),
    box([-21,17,1],[21,20,7],M.house),
    cyl([-9,-2,0],8,1,15,M.steel),cyl([-9,-2,0],6,15,15.5,M.steelDk),
    cyl([10,-2,0],8,1,15,M.steel),cyl([10,-2,0],6,15,15.5,M.steelDk),
    box([-20,8,7],[-4,14,9],M.house),
    box([-2,6,7],[20,16,10],M.olive),
    sphere([-9,-2,15.2],2.4+0.6*(phase%2),glow),sphere([10,-2,15.2],2.4+0.6*((phase+1)%2),glow),
    // Detail: stack bands and ladders, pipe bridge, roof vents, windows.
    ...D([
      ...[5,10].flatMap(z=>[cyl([-9,-2,0],8.25,z,z+0.6,M.steelDk),cyl([10,-2,0],8.25,z,z+0.6,M.steelDk)]),
      ...ladder(-9,6,1,14.5),...ladder(10,6,1,14.5),
      cyl([0.5,4,5.5],0.8,-3,3,M.steelDk,"x"),
      ...vent(6,11,10),...vent(14,11,10),
      // High-voltage conduit and insulators along the transformer deck.
      cyl([0,14,11.5],0.45,1,18,M.steel,"x"),
      ...[2,10,17].flatMap(x=>[
        cyl([x,14,0],0.65,10,11.9,M.steelDk),
        cyl([x,14,0],1,10.8,11.25,M.concrete),
        cyl([x,14,0],1,11.45,11.9,M.concrete),
      ]),
      ...windows(-2,20,16,3,6,4),
      ...windows(-20,-4,20,3,5.5,3),
      // Cooling stack collars and their exposed fasteners.
      ...[-9,10].flatMap(x=>[
        ...[-1,1].map(side=>cyl([x+side*7,-2,0],0.52,15,15.35,M.fastener)),
        cyl([x,4.95,0],0.55,15,15.35,M.fastener),
      ]),
      box([1,15.1,10],[18,16,10.55],M.steelDk),
      ...[2,10,17].map(x=>box([x-0.5,15,10.55],[x+0.5,16.05,10.9],M.fastener)),
    ]),
  ];
}
// Refinery (PROC, 3x3): silo bank, processing hall and an unloading pad on
// the south side where the harvester docks. dump = 0..1 tips the hopper.
function refinery({lights=0,full=false,dump=0,siphon=-1}={}){
  const lit=full?(lights%2?M.light:M.lightOff):(lights%3===0?M.greenLt:M.lightOff);
  const tilt=dump*4;
  // While siphoning, the vats light up in turn as the crystal arrives.
  const vat=k=>siphon>=0&&((Math.round(siphon*4)+k)%2===0)?{ramp:"crystal",lo:0,hi:1,glow:true}:M.crystal;
  return [
    pad(72,72),
    // Silos open at the top on a vat of crystal: the link to the harvester's
    // load and the crystal fields.
    cyl([-22,-15,0],8,1,14,M.steel),cyl([-22,-15,0],6.3,14,14.6,vat(0)),
    cyl([-3,-15,0],8,1,14,M.steel),cyl([-3,-15,0],6.3,14,14.6,vat(1)),
    box([-32,-6,1],[18,14,12],M.concrete),
    box([-32,11,1],[18,14,12],M.house),
    box([18,-20,1],[34,14,16],M.olive),
    box([20,-18,16],[32,-4,18],M.house),
    box([-12,14,1],[16,34,2],M.concDk),
    box([-10,16,2],[14,32,3+tilt],M.steelDk),
    // Highlight the approach at map scale and signal the transfer at the bay.
    ...[-12,14].flatMap(x=>[
      box([x,15,2],[x+2,34,3.2],M.track),
      ...stripes(x,16,x+2,34,3.2,3,"y"),
    ]),
    box([16,18,1],[20,22,4],M.steelDk),
    box([16.3,18.3,4],[19.7,21.7,5.1],
      siphon>=0?M.greenLt:dump>0?M.light:M.lightOff),
    // Unloading: the load heaps on the platform as the harvester tips it.
    ...(dump>0.05?[sphere([2,24,2+tilt*0.6],2.5+dump*3.5,M.crystal),sphere([-3,27,2+tilt*0.4],1.5+dump*2.5,M.crystal)]:[]),
    box([-4,-4,12],[10,4,14],M.glass),
    sphere([-30,12,13],1.6,lit),sphere([16,12,13],1.6,lit),sphere([33,-6,17],1.6,lit),
    // Detail: silo bands and ladders, feed pipes, hall roof seams and vents,
    // windows, hazard stripes round the unloading pad.
    ...D([
      ...[4,8,12].flatMap(z=>[cyl([-22,-15,0],8.25,z,z+0.6,M.steelDk),cyl([-3,-15,0],8.25,z,z+0.6,M.steelDk)]),
      ...ladder(-22,-7,1,13.5),...ladder(-3,-7,1,13.5),
      cyl([-12.5,-15,11],0.9,-15,-10,M.steelDk,"x"),
      cyl([-22,-5,11.5],0.8,-8,-6,M.steelDk,"y"),cyl([-3,-5,11.5],0.8,-8,-6,M.steelDk,"y"),
      ...seams(-32,-6,-4,11,12,4,"y"),
      ...vent(-26,4,12),...vent(-18,4,12),
      ...windows(-30,-12,14,3,7,4),
      ...windows(20,32,14,8,12,3),
      ...vent(22,-12,18,2),...vent(30,-12,18,2),
      ...stripes(-12,34,16,35.2,1,2),
      // The hopper floor rises with the load. Two side runners keep its
      // travel visible beside the crystal, while the feed line stays fixed.
      ...[-8,12].map(x=>box([x,18,3+tilt],[x+0.85,31,3.4+tilt],M.steel)),
      cyl([0,-4.75,13],0.55,-21,17,M.steelDk,"x"),
      ...[-20,-4,15].map(x=>cyl([0,-4.75,13],0.8,x,x+0.85,M.fastener,"x")),
    ]),
  ];
}
// Barracks (PYLE, 2x2): two arched huts (the silhouette no other roster
// building has), house-coloured doors, a mast and a flag that waves.
function barracks({wave=0}={}){
  const w=Math.sin(wave/10*Math.PI*2);
  const huts=[-12.5,5];
  return [
    pad(48,48),
    ...huts.map(x=>vault(x,-14.5,13,1,8,M.olive)),
    ...huts.flatMap(x=>[box([x-3,13,1],[x+3,13.6,6.5],M.house),box([x-2,13.2,1],[x+2,13.9,5.2],M.track)]),
    box([-4.5,-6,1],[-3,8,4],M.oliveDk),
    cyl([16,10,0],0.9,1,16,M.steel),
    box([16,10+w*0.6,12],[22,10.6+w*1.2,16],M.house),
    // Detail: ribs over the arches, end windows, sandbags along the front,
    // a drill-yard line.
    ...D([
      ...huts.flatMap(x=>[-10,-5,0,5,10].map(y=>vault(x,y,y+0.5,1,8.25,M.oliveDk,7))),
      ...huts.flatMap(x=>[box([x-6,13,3],[x-4.2,13.5,5],M.glass),box([x+4.2,13,3],[x+6,13.5,5],M.glass)]),
      ...[...Array(9).keys()].map(i=>box([-20+i*3.6,18.5,1],[-17+i*3.6,20.5,2.2],M.sand)),
      ...stripes(8,16,13,22,1,1.2,"y"),
      cyl([16,10,0],1.6,1,1.8,M.concrete),
      // Canvas awnings over the hut doors, with a folded front hem.
      ...huts.flatMap(x=>[
        box([x-2.8,13.65,5.7],[x+2.8,15,6.1],M.canvas),
        box([x-2.8,14.65,5.55],[x+2.8,15.15,5.85],M.canvasSeam),
        ...[-2.2,2.2].map(dx=>box([x+dx-0.25,14.4,4.6],[x+dx+0.25,14.85,5.8],M.steelDk)),
      ]),
    ]),
  ];
}
// Vehicle factory (WEAP, 3x3): tall assembly hall with a big south door.
// The door is drawn by the separate WEAP2 overlay (doorOnly) so the engine
// can animate it; open = 0..1.
function factory({open=0,doorOnly=false,damaged=false}={}){
  const door=[];
  const h=10*(1-open);
  if(h>0.4){
    const bottom=12-h;
    door.push(box([-14,24,bottom],[14,26,12],damaged?M.steelDk:M.steel));
    if(damaged)for(const x of [-9,-2,6])door.push(box([x,26,Math.max(bottom,4)],[x+2.5,26.3,12],M.burnt));
    // The lower rail moves with the shutter and stays visible against the bay.
    door.push(box([-14,26,bottom],[14,26.6,Math.min(bottom+1.4,12)],damaged?M.track:M.olive));
    // The panel joints are part of the moving door and disappear at the lintel.
    door.push(...D([2.6,5.2,7.8].filter(offset=>bottom+offset+0.35<12).map(offset=>
      box([-13.5,26,bottom+offset],[13.5,26.22,bottom+offset+0.35],damaged?M.burnt:M.steelDk)
    )));
  }
  if(doorOnly)return door;
  return [
    pad(72,72),
    // Split the hall around the bay so the raised shutter reveals a recess.
    box([-32,-24,1],[32,13,12],M.concrete,{roof:false}),
    box([-32,13,1],[-14,24,12],M.concrete,{roof:false}),
    box([14,13,1],[32,24,12],M.concrete,{roof:false}),
    box([-14,13,1],[14,13.5,12],M.track,{roof:false}),
    box([-14,13.5,1],[14,26,1.5],M.steelDk,{roof:false}),
    box([-32,-24,12],[32,-21,13.5],M.house,{roof:false}),
    // Sawtooth roof: four ridges, each with a glazed south face.
    ...[0,1,2,3].flatMap(i=>{const y0=-19+i*10.25,y1=y0+10.25;
      const t=slope([-30,y0,12],[30,y1,16],12.4,{ramp:"steel",lo:5,hi:14});t.roof={min:[-30,y1-3,15.9],max:[30,y1,16]};
      // The glazing faces away from the light; keep it bright (lit inside).
      return [t,box([-29,y1,12.6],[29,y1+0.35,15.7],{ramp:"glass",lo:0,hi:2,spec:0.6})];}),
    box([-17,23,1],[-14,28,13],M.steel),box([14,23,1],[17,28,13],M.steel),
    box([-17,26,12],[17,28,14.5],M.house),
    box([-14,26,1],[14,28,1.6],M.steel),
    box([-12,28,1],[12,34,1.2],M.concDk),
    // Detail: roof trusses, skylight frames, vents, wall windows, hazard
    // stripes on the apron.
    ...D([
      ...[0,1,2,3].flatMap(i=>{const y1=-8.75+i*10.25;return [-24,-18,-12,-6,0,6,12,18,24].map(x=>box([x-0.3,y1+0.35,12.6],[x+0.3,y1+0.6,15.7],M.steel));}),
      ...vent(-20,-19.6,16),...vent(20,-19.6,16),
      // Fasteners pin the house-coloured lintel to its two steel jambs.
      ...[-15,15].flatMap(x=>[12.8,13.8].flatMap(z=>[
        cyl([x,28,z],0.58,28,28.25,M.steelDk,"y"),
        cyl([x,28,z],0.38,28.25,28.58,M.fastener,"y"),
      ])),
      ...windows(-32,-16,24,6,10,3),...windows(16,32,24,6,10,3),
      ...stripes(-12,33,12,34,1,2),
      ...stripes(-14,30,-12,34,1,1,"y"),...stripes(12,30,14,34,1,1,"y"),
      // Shutter guide channels stay with the jambs as the door rises.
      ...[-16.1,15.2].map(x=>box([x,28,2.4],[x+0.9,28.3,11.8],M.steelDk)),
      ...[-8,8].map(x=>box([x-0.36,28.8,1.2],[x+0.36,32.8,1.4],M.steel)),
    ]),
  ];
}
// Guard tower (GTWR, 1x1): sandbagged base, post and an armoured gun cab.
// Set south of centre so the cab and gun stay inside the 24x24 frame; house
// colour is a band round the cab, not the whole roof.
const GUARD_TOWER_BUILD_FRAMES=12;
function guardTower(stage=GUARD_TOWER_BUILD_FRAMES-1){
  if(stage<3){
    return [
      cyl([0,4,0],[4.5,6,7][stage],0,[0.8,1.4,2.2][stage],M.sand),
      ...(stage===2?[cyl([0,4,0],5,2.2,2.8,M.sand)]:[]),
    ];
  }

  const postTop=Math.min(8,3.8+(stage-3)*1.4);
  const parts=[
    cyl([0,4,0],7,0,2.2,M.sand),
    cyl([0,4,0],5,2.2,2.8,M.sand),
    cyl([0,4,0],2.6,2,postTop,M.concrete),
    ...D([
      ...[...Array(10).keys()].map(i=>{const a=i/10*Math.PI*2;return box([Math.cos(a)*6-1,4+Math.sin(a)*6-0.7,1.4],[Math.cos(a)*6+1,4+Math.sin(a)*6+0.7,2.5],M.sand);}),
      ...ladder(0,6.6,2.8,postTop),
    ]),
  ];
  if(stage<7)return parts;
  if(stage===7)return [...parts,box([-4.5,0,8],[4.5,7.5,8.8],M.steelDk)];
  parts.push(box([-4.5,0,8],[4.5,7.5,stage===8?10.3:11.5],M.olive));
  if(stage>=9)parts.push(
    box([-5.3,-0.2,9.8],[5.3,8.6,10.8],M.house),
    box([-5,-0.5,11.5],[5,8,12.3],M.oliveDk),
    box([-3,-0.4,8.6],[3,0,9.6],M.glass),
    ...D([
      box([-3.7,7.5,9],[-1.2,7.9,9.7],M.glass),
      box([1.2,7.5,9],[3.7,7.9,9.7],M.glass),
      box([-4.3,7.5,8.5],[4.3,8.1,8.9],M.steelDk),
      cyl([1.5,4,0],1,12.3,12.7,M.olive),
      // Raised hatch rim, hinge fasteners and a handle on the finished cab.
      cyl([1.5,4,0],0.8,12.7,12.85,M.steelDk),
      ...[0.95,2.05].map(x=>cyl([x,4.45,0],0.23,12.72,13,M.fastener)),
      box([1.25,3.25,12.72],[1.75,3.65,13.1],M.steel),
    ]),
  );
  if(stage>=10)parts.push(cyl([0,-1.5,9.2],0.6,-3.5,0,M.steelDk,"y"));
  if(stage===GUARD_TOWER_BUILD_FRAMES-1)
    parts.push(...D([cyl([-3.5,6.5,0],0.25,12.3,15,M.steelDk)]));
  return parts;
}

// ----- infantry -----
// Rifle infantry (E1). pose: {walk (0..1 phase), aim (bool), prone (bool),
// crawl phase, fall (0..1 death), kneel}. Faces north in model space.
function rifleman(p={}){
  if(p.fall!==undefined){
    // Toppling backward: lean the soldier toward +y and lower him.
    const f=Math.min(1,p.fall);
    const lean=f*5;
    return [
      box([-1.6,-1+lean*0.4,0],[1.6,2+lean,Math.max(1.2,5.5-f*4.5)],M.uniform),
      sphere([0,lean+1,Math.max(1.4,7.6-f*6)],1.5,M.skin),
      sphere([0,lean+1.2,Math.max(1.8,8.2-f*6)],1.4,M.house),
      ...(f>0.5?[box([-3,lean-1,0],[3,lean+1.5,0.4],M.burnt)]:[]),
    ];
  }
  if(p.prone){
    const c=Math.sin((p.crawl||0)*Math.PI*2)*0.8;
    return [
      box([-1.6,-2,0],[1.6,4.5,1.8],M.uniform),
      box([-1.3,0.5,1.8],[1.3,3,2.6],M.oliveDk),
      box([-1.4+c*0.3,4.5,0],[-0.2+c*0.3,6.5,1.2],M.oliveDk),box([0.2-c*0.3,4.5,0],[1.4-c*0.3,6.5,1.2],M.oliveDk),
      sphere([0,-3.4,1.6],1.5,M.skin),sphere([0,-3.2,2.2],1.4,M.house),
      cyl([0.9,-6,1.2],0.45,-6.5,-2,M.steel,"y"),
      // The canvas pack lies flat against the back when prone.
      ...D([
        box([-1.17,0.7,2.6],[1.17,2.9,2.88],M.canvas),
        box([-1.23,0.62,2.88],[1.23,1.23,3.05],M.canvas),
        ...[-0.82,0.82].map(x=>box([x-0.08,0.74,2.87],[x+0.08,2.83,3.1],M.canvasSeam)),
        box([-1.1,1.42,2.88],[1.1,1.6,2.97],M.canvasSeam),
      ]),
      ...(p.flash?[sphere([0.9,-7.1,1.3],0.75,M.flame,{noShadow:true}),sphere([0.9,-6.9,1.6],0.4,M.flameCore,{noShadow:true})]:[]),
    ];
  }
  const stride=Math.sin((p.walk||0)*Math.PI*2)*2.2;
  const swing=stride*0.45;
  const kneel=p.kneel?2.6:0;
  const legs=p.kneel?[
    box([-1.5,-2.8,0],[-0.2,-0.5,1.1],M.oliveDk),
    box([-1.5,-2.2,0.7],[-0.2,0.4,2.4],M.uniform),
    box([0.2,-0.5,0],[1.5,2.5,1.2],M.oliveDk),
  ]:[
    box([-1.5,-0.9+stride,0],[-0.2,0.8+stride,3.2],M.oliveDk),
    box([0.2,-0.9-stride,0],[1.5,0.8-stride,3.2],M.oliveDk),
  ];
  const parts=[
    ...legs,
    box([-1.9,-1.1,3-kneel],[1.9,1.4,6.6-kneel],M.uniform),
    box([-1.5,1.4,3.6-kneel],[1.5,2.4,6.1-kneel],M.oliveDk),
    box([-1.9,-0.4,5.6-kneel],[1.9,0.6,6.6-kneel],M.house),
    sphere([0,0,7.7-kneel],1.4,M.skin),
    sphere([0,0.2,8.3-kneel],1.35,M.house),
  ];
  if(p.aim){
    parts.push(cyl([1.0,-3.2,6.2-kneel],0.5,-5.8,-0.8,M.steel,"y"));
    parts.push(box([0.4,-2.2,5.4-kneel],[1.8,-0.6,6.4-kneel],M.uniform));
    if(p.flash)parts.push(sphere([1.0,-5.9,5.6-kneel],0.8,M.flame,{noShadow:true}),sphere([1.0,-5.7,5.9-kneel],0.45,M.flameCore,{noShadow:true}));
  }else{
    parts.push(cyl([1.9,0.2+swing,4],0.45,Math.max(0.65,1.2-kneel),6.8-kneel,M.steel,"z"));
    parts.push(box([-2.6,-0.6-swing,3.4-kneel],[-1.9,0.6-swing,6-kneel],M.uniform));
  }
  if(p.wave){parts.push(box([-2.8,-0.6,6.4-kneel],[-1.9,0.6,6.4-kneel+2.6*p.wave],M.skin));}
  // HD cloth folds project from the field pack and jacket. The seams
  // follow the torso down into the kneeling pose.
  parts.push(...D([
    box([-1.35,2.4,4.1-kneel],[1.35,2.7,5.8-kneel],M.canvas),
    box([-1.4,2.65,5.28-kneel],[1.25,2.96,5.88-kneel],M.canvas),
    box([-1.25,2.69,4.87-kneel],[1.05,2.82,5.16-kneel],M.canvasSeam),
    box([-1.1,2.7,4.3-kneel],[0.8,2.83,4.56-kneel],M.canvasSeam),
    // Folded pack flap, webbing and short stitches at the lip.
    ...[-0.87,0.87].map(x=>box([x-0.11,2.68,4.14-kneel],[x+0.11,2.97,5.6-kneel],M.canvasSeam)),
    ...[-0.65,-0.22,0.22,0.65].map(x=>
      box([x-0.095,2.96,5.38-kneel],[x+0.095,3.07,5.53-kneel],M.sand)),
    // Shoulder webbing continues over the back of the jacket.
    ...[-1.28,1.28].map(x=>box([x-0.15,0.65,6.6-kneel],[x+0.15,1.46,6.8-kneel],M.canvasSeam)),
    box([-1.5,-1.43,5.02-kneel],[-0.2,-1.1,5.44-kneel],M.uniform),
    box([-1.36,-1.46,4.71-kneel],[-0.46,-1.1,4.96-kneel],M.oliveDk),
  ]));
  // Detail: belt, ammo pouches, helmet brim.
  parts.push(...D([
    box([-1.95,-1.15,3.6-kneel],[1.95,1.45,4.1-kneel],M.track),
    box([-1.6,-1.35,3.7-kneel],[-0.6,-1.1,4.6-kneel],M.oliveDk),box([0.6,-1.35,3.7-kneel],[1.6,-1.1,4.6-kneel],M.oliveDk),
    cyl([0,0.2,0],1.6,7.9-kneel,8.1-kneel,M.houseDk),
  ]));
  return parts;
}

// A box turned by angle (radians) about a vertical axis through [cx,cy]: a
// convex polyhedron, for parts that rotate within one model (the comms
// centre's antenna). Plane n.p = d turns to (Rn).p' = d - n.c + (Rn).c.
function turnedBox(min,max,mat,angle,[cx,cy]=[0,0],extra={}){
  const c=Math.cos(angle),s=Math.sin(angle);
  const turn=([x,y,z])=>[cx+(x-cx)*c-(y-cy)*s,cy+(x-cx)*s+(y-cy)*c,z];
  const planes=[[[-1,0,0],-min[0]],[[1,0,0],max[0]],[[0,-1,0],-min[1]],[[0,1,0],max[1]],
    [[0,0,-1],-min[2]],[[0,0,1],max[2]]].map(([n,d])=>{
    const r=[n[0]*c-n[1]*s,n[0]*s+n[1]*c,n[2]];
    return {n:r,d:d-(n[0]*cx+n[1]*cy)+(r[0]*cx+r[1]*cy)};
  });
  const corners=[0,1,2,3,4,5,6,7].map(i=>turn([i&1?max[0]:min[0],i&2?max[1]:min[1],i&4?max[2]:min[2]]));
  const lo=[0,1,2].map(k=>Math.min(...corners.map(v=>v[k]))),hi=[0,1,2].map(k=>Math.max(...corners.map(v=>v[k])));
  return {shape:"poly",mat,bounds:[lo,hi],planes,...extra};
}

// A flat polygonal disk (a prism of `sides` faces) centred at c, facing
// along `normal`, for dish antennas at any angle.
function disk(c,normal,r,thick,mat,sides=12,extra={}){
  const len=Math.hypot(...normal),n=normal.map(v=>v/len);
  const ref=Math.abs(n[2])<0.9?[0,0,1]:[1,0,0];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const nrm=v=>{const l=Math.hypot(...v);return v.map(x=>x/l);};
  const u=nrm(cross(n,ref)),v=cross(n,u),dotc=w=>w[0]*c[0]+w[1]*c[1]+w[2]*c[2];
  const planes=[{n,d:dotc(n)+thick/2},{n:n.map(x=>-x),d:-dotc(n)+thick/2}];
  const verts=[];
  for(let k=0;k<sides;k++){
    const t=k/sides*Math.PI*2,w=[0,1,2].map(i=>u[i]*Math.cos(t)+v[i]*Math.sin(t));
    planes.push({n:w,d:dotc(w)+r*Math.cos(Math.PI/sides)});
    for(const s of [-1,1])verts.push([0,1,2].map(i=>c[i]+w[i]*r+n[i]*s*thick/2));
  }
  const lo=[0,1,2].map(i=>Math.min(...verts.map(p=>p[i]))),hi=[0,1,2].map(i=>Math.max(...verts.map(p=>p[i])));
  return {shape:"poly",mat,bounds:[lo,hi],planes,...extra};
}

// ----- comms centre and walls (owner playtest, 2026-12-02) -----
// Comms centre (HQ, 2x2; the building that switches the radar on): a low
// operations block across the south half, and a radar tower whose antenna
// turns a full circle over the idle loop (bdata.cpp:3800, 16 frames). The
// engine's foundation (ComList, bdata.cpp:132) occupies the north-west,
// south-west and south-east cells; the north-east cell is overlap only, so
// units pass through it. The tower stands in the north-west cell and the
// north-east corner is left as bare pad. sweep = 0..1 is the antenna's
// turn; blink lights the aerial.
function commsCenter({sweep=0,blink=0}={}){
  const tx=-11,ty=-5,a=sweep*Math.PI*2;
  // The dish faces outward along the sweep, tilted up towards the sky.
  const face=[Math.sin(a),-Math.cos(a),0.7];
  const fl=Math.hypot(...face),f=face.map(v=>v/fl);
  const hub=[tx,ty,12.6];
  const dishC=[0,1,2].map(k=>hub[k]+f[k]*1.2);
  return [
    pad(48,48),
    // Operations block across the south half, house colour along its front
    // and a raised control room with a window band.
    box([-21,2,1],[21,20,8],M.concrete),
    box([-21,17.6,1],[21,20,8],M.house),
    box([-19,4,8],[-2,15,12],M.concrete),
    box([-19.4,3.6,12],[-1.6,15.4,12.8],M.steelDk),
    box([-19.4,13.4,12],[-1.6,15.4,12.8],M.house),
    box([-19,14.6,8.8],[-2,15,11.2],M.glass),
    // Rooftop plant on the east wing.
    box([3,8,8],[9,13,10],M.steel),box([12,8,8],[18,13,10],M.steel),
    // Radar tower: a concrete plinth, a steel mast and a dish on a yoke that
    // sweeps a full circle over the idle loop.
    box([tx-6,ty-5,1],[tx+6,ty+6,6],M.concDk),
    cyl([tx,ty,0],2.1,6,11.6,M.steel),
    cyl([tx,ty,0],2.9,11.6,12.2,M.steelDk),
    disk(dishC,f,6.4,0.9,M.steel),
    disk([0,1,2].map(k=>dishC[k]+f[k]*0.55),f,5.0,0.3,M.concrete),
    cyl(hub,0.9,12.2,13.6,M.steelDk),
    sphere([0,1,2].map(k=>dishC[k]+f[k]*3.6),0.9,M.house),
    // Whip aerial with a warning light on the operations roof.
    cyl([19,4,0],0.6,8,17,M.steelDk),
    sphere([19,4,17.4],1.1+0.3*(blink%2),blink%2?M.light:M.lightOff),
    ...D([
      ...ladder(tx+3,ty+6,1,6),
      ...vent(6,7,8),...vent(13,7,8),...vent(18,12,8),
      ...windows(-20,20,20,3,5.5,9),
      box([-21,2,7.4],[21,2.6,8],M.steelDk),
      // Feed struts from the rim to the receiver.
      ...[0,1,2].map(k=>{const t=k/3*Math.PI*2;return sphere([0,1,2].map(i=>dishC[i]+f[i]*1.8),0.35,M.steelDk);}),
    ]),
  ];
}

// Walls are map overlays drawn centred on their 24x24 cell (cell.cpp:1079).
// Frame = connections N=1, E=2, S=4, W=8 (Wall_Update, cell.cpp:1466) plus
// 16 per damage stage. The oblique view lifts a wall's top K*h above its
// footprint, so: the east-west run sits south of the cell centre to keep a
// lone post inside the frame; north arms end at the cell edge (the
// neighbour draws what the frame clips); south arms run K*h past the edge so
// their top face, not their end face, meets the next cell. K is render.js's.
const WALL_K=0.75,WALL_Y=2;
function wallRuns(mask,t,h,part){
  const half=t/2,out=[...part(-half,WALL_Y-half,half,WALL_Y+half,"post")];
  if(mask&1)out.push(...part(-half,-12,half,WALL_Y,"ns"));
  if(mask&4)out.push(...part(-half,WALL_Y,half,12+WALL_K*h,"ns"));
  if(mask&2)out.push(...part(0,WALL_Y-half,12,WALL_Y+half,"ew"));
  if(mask&8)out.push(...part(-12,WALL_Y-half,0,WALL_Y+half,"ew"));
  return out;
}
// Sandbag wall: two courses of bags laid along the run, staggered, with a
// darker seam where bags meet.
function sandbagWall(mask){
  const t=7,h=5;
  return wallRuns(mask,t,h,(x0,y0,x1,y1,kind)=>{
    const along=kind==="ns"?"y":"x",out=[];
    const [a0,a1]=along==="x"?[x0,x1]:[y0,y1],[b0,b1]=along==="x"?[y0,y1]:[x0,x1];
    if(kind==="post"){
      for(const [z,r] of [[1.4,1.6],[3.6,1.5]])for(const b of [b0+1.8,b1-1.8])
        out.push(sphere(along==="x"?[(a0+a1)/2,b,z]:[b,(a0+a1)/2,z],r+0.9,M.sand));
      return out;
    }
    for(const [z,r,shift] of [[1.4,1.6,0],[3.6,1.5,2.4]]){
      for(const b of [b0+1.8,b1-1.8]){
        for(let s=Math.floor((a0-shift)/4.8)*4.8+shift;s<a1;s+=4.8){
          const lo=Math.max(a0,s+0.25),hi=Math.min(a1,s+4.55);
          if(hi-lo<0.6)continue;
          const c=along==="x"?[0,b,z]:[b,0,z];
          out.push(cyl(c,r,lo,hi,M.sand,along));
          out.push(cyl(c,r*0.82,Math.max(a0,s-0.25),Math.min(a1,s+0.25),M.canvasSeam,along,{detail:true}));
        }
      }
    }
    return out;
  });
}
// Concrete wall: cast panels with a capping beam and panel joints. Damage
// stage 1 knocks chunks off the cap and cracks the face; stage 2 breaks the
// top down unevenly, shows reinforcing bars and heaps rubble at the foot.
function concreteWall(mask,damage=0){
  const t=7,h=8;
  const seed=k=>{let n=(mask*7919+k*104729+damage*15485863)>>>0;n^=n<<13;n^=n>>>17;n^=n<<5;return (n>>>0)/4294967296;};
  return wallRuns(mask,t,h,(x0,y0,x1,y1,kind)=>{
    const out=[];
    const along=kind==="ns"?1:0,a0=along?y0:x0,a1=along?y1:x1;
    const span=(lo,hi,z0,z1,mat,inset=0,extra={})=>box(
      along?[x0+inset,lo,z0]:[lo,y0+inset,z0],along?[x1-inset,hi,z1]:[hi,y1-inset,z1],mat,extra);
    // Panels of about 4 px; each panel's top drops with damage.
    const n=Math.max(1,Math.round((a1-a0)/4)),w=(a1-a0)/n;
    for(let i=0;i<n;i++){
      const lo=a0+i*w,hi=a0+(i+1)*w,k=Math.round(lo*3)+(kind==="post"?1000:0);
      const drop=damage===0?0:damage===1?(seed(k)<0.35?2+seed(k+1)*2:0):1.5+seed(k+2)*4;
      const top=h-drop;
      out.push(span(lo,hi,1,top,M.concrete));
      if(drop<0.5)out.push(span(lo,hi,top,top+0.9,M.concrete,-0.45));
      out.push(span(hi-0.6,hi,1.5,top-0.6,M.concDk,-0.08,{detail:true}));
      if(drop<0.5)out.push(span(hi-0.6,hi,top+0.9,top+1.0,M.concDk,0.4,{detail:true}));
      if(damage>0&&seed(k+3)<0.5)out.push(span(lo+0.6,lo+1.0,2,top-0.8,M.track,-0.08,{detail:true}));
      if(damage===2&&drop>2.5)for(const f of [0.3,0.7]){
        const at=lo+(hi-lo)*f;
        out.push(along?cyl([(x0+x1)/2+(f-0.5)*3,at,0],0.3,top,top+1.6,M.steelDk):cyl([at,(y0+y1)/2+(f-0.5)*3,0],0.3,top,top+1.6,M.steelDk));
      }
    }
    // Rubble at the foot of a damaged east-west run, on the visible side.
    if(damage>0&&kind==="ew"){
      for(let r=0;r<damage;r++){
        const at=a0+(a1-a0)*(0.25+0.5*seed(r+50)),rad=0.7+seed(r+70)*0.5;
        out.push(sphere([at,y1+0.4,rad*0.5],rad,M.concrete));
      }
    }
    return out;
  });
}

module.exports={M,box,cyl,sphere,slope,flame,vault,moved,disk,tankBody,tankTurret,jeepBody,jeepTurret,harvester,tiberiumCart,mcv,commsCenter,sandbagWall,concreteWall,turnedBox,
  constructionYard,powerPlant,refinery,barracks,factory,guardTower,GUARD_TOWER_BUILD_FRAMES,rifleman};

