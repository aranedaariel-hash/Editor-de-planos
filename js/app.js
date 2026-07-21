"use strict";
// ----------------------------------------------------------------------------
//  Modelo
// ----------------------------------------------------------------------------
const LAYERS = {
  muros:  {name:'Muros',         color:'#2b2b2b', kind:'wall',  width:5,   dash:null},
  agua:   {name:'Agua',          color:'#1e6fd6', kind:'pipe',  width:2.4, dash:null},
  gas:    {name:'Gas',           color:'#e0a500', kind:'pipe',  width:2.4, dash:[6,4]},
  luz:    {name:'Electricidad',  color:'#d62828', kind:'pipe',  width:2.4, dash:[2,4]},
  cloaca: {name:'Cloaca',        color:'#2a9d3a', kind:'pipe',  width:2.8, dash:[10,5]},
};
// Símbolos puntuales: path en un cuadro de 1m centrado en (0,0), escala en metros
const SYMBOLS = {
  inodoro: {name:'Inodoro', layer:'cloaca', w:0.5, h:0.7,  fam:'san'},
  lavabo:  {name:'Lavabo',  layer:'agua',   w:0.55, h:0.45, fam:'san'},
  pileta:  {name:'Pileta',  layer:'agua',   w:0.6, h:0.5,  fam:'coc'},
  luzboca: {name:'Boca luz',layer:'luz',    w:0.4, h:0.4,  fam:'ele'},
  llave:   {name:'Llave',   layer:'luz',    w:0.3, h:0.3,  fam:'ele'},
  gasart:  {name:'Artef. gas', layer:'gas', w:0.6, h:0.5,  fam:'gas'},
};

// Tipos de abertura. family define el símbolo en planta; def=ancho típico, h=alto, sill=antepecho (m)
const OPENING_TYPES = {
  puerta:        {name:'Puerta',            cat:'puerta', family:'swing',   def:0.80, h:2.05, sill:0},
  puerta_doble:  {name:'Puerta doble',      cat:'puerta', family:'double',  def:1.40, h:2.05, sill:0},
  corrediza:     {name:'Puerta corrediza',  cat:'puerta', family:'slide',   def:1.20, h:2.05, sill:0},
  porton:        {name:'Portón',            cat:'puerta', family:'slide',   def:2.50, h:2.10, sill:0},
  arcada:        {name:'Arcada / Vano',     cat:'vano',   family:'opening', def:0.90, h:2.10, sill:0},
  ventana:       {name:'Ventana',           cat:'ventana',family:'window',  def:1.20, h:1.10, sill:1.00},
  ventana_balcon:{name:'Ventana balcón',    cat:'ventana',family:'window',  def:1.50, h:2.05, sill:0},
  ventanal:      {name:'Ventanal',          cat:'ventana',family:'window',  def:2.00, h:1.80, sill:0.40},
};
function otypeOf(it){ return it.otype || (it.sub==='window'?'ventana':'puerta'); }

const GRID = 0.25;            // grilla visual (m)
let   SNAP = 0.05;            // paso de imantado a grilla (m) — configurable
const STORE_KEY = 'plano_editor_v1';

let state = {
  items: [],                 // {id, kind, layer, ...}
  meta: {title:'Plano sin título', loc:''},
};
let view = {minX:-1, minY:-1, w:18, h:12}; // viewBox en metros
let ui = {
  tool:'select', layer:'muros', sym:null, wallWidth:0.12, doorHand:'izq', doorSwing:'adentro', dimMode:'eje',
  draft:null,                // {layer, points:[]}
  sel:null,                  // id seleccionado
  drag:null,                 // arrastre de item
  pan:null,                  // arrastre de vista
  mouse:{x:0,y:0},
  nextRoom:1,
};
let idc = 1;
const uid = ()=> 'i'+(idc++);

const svg = document.getElementById('svg');
const SVGNS = 'http://www.w3.org/2000/svg';

// ----------------------------------------------------------------------------
//  Utilidades de geometría / transformación
// ----------------------------------------------------------------------------
const snap = v => Math.round(v/SNAP)*SNAP;
function toWorld(evt){
  const p = svg.createSVGPoint(); p.x = evt.clientX; p.y = evt.clientY;
  const m = svg.getScreenCTM().inverse();
  const w = p.matrixTransform(m);
  return {x:w.x, y:w.y};
}
const dist = (a,b)=> Math.hypot(a.x-b.x, a.y-b.y);
function polyLen(pts){ let L=0; for(let i=1;i<pts.length;i++) L+=dist(pts[i-1],pts[i]); return L; }
function distToSeg(p,a,b){
  const dx=b.x-a.x, dy=b.y-a.y; const L2=dx*dx+dy*dy;
  let t = L2? ((p.x-a.x)*dx+(p.y-a.y)*dy)/L2 : 0; t=Math.max(0,Math.min(1,t));
  return Math.hypot(p.x-(a.x+t*dx), p.y-(a.y+t*dy));
}
// ---- Ambientes: soportan rectángulo {x,y,w,h} o polígono {poly:[{x,y},...]} ----
function roomPts(it){
  if(it.poly) return it.poly;
  return [{x:it.x,y:it.y},{x:it.x+it.w,y:it.y},{x:it.x+it.w,y:it.y+it.h},{x:it.x,y:it.y+it.h}];
}
function roomArea(it){
  if(!it.poly) return it.w*it.h;
  const p=it.poly; let a=0;
  for(let i=0,n=p.length;i<n;i++){ const q=p[(i+1)%n]; a+=p[i].x*q.y - q.x*p[i].y; }
  return Math.abs(a)/2;
}
function roomCentroid(it){
  if(!it.poly) return {x:it.x+it.w/2, y:it.y+it.h/2};
  const p=it.poly; let a=0,cx=0,cy=0;
  for(let i=0,n=p.length;i<n;i++){ const q=p[(i+1)%n]; const cr=p[i].x*q.y-q.x*p[i].y; a+=cr; cx+=(p[i].x+q.x)*cr; cy+=(p[i].y+q.y)*cr; }
  if(Math.abs(a)<1e-9){ let sx=0,sy=0; for(const pt of p){sx+=pt.x;sy+=pt.y;} return {x:sx/p.length, y:sy/p.length}; }
  a*=0.5; return {x:cx/(6*a), y:cy/(6*a)};
}
function roomContains(it,w){
  if(!it.poly) return w.x>=it.x && w.x<=it.x+it.w && w.y>=it.y && w.y<=it.y+it.h;
  const p=it.poly; let inside=false;
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    if(((p[i].y>w.y)!==(p[j].y>w.y)) && (w.x < (p[j].x-p[i].x)*(w.y-p[i].y)/(p[j].y-p[i].y)+p[i].x)) inside=!inside;
  }
  return inside;
}
// ---- Anidado de ambientes: subambientes = huecos del ambiente que los contiene ----
function ptOnRoomBoundary(r,p,eps){
  const pts=roomPts(r);
  for(let i=0;i<pts.length;i++){ const a=pts[i], b=pts[(i+1)%pts.length]; if(distToSeg(p,a,b)<eps) return true; }
  return false;
}
// ¿el ambiente h está contenido en r? (tolera que compartan paredes / vértices en el borde)
function roomInside(h,r){
  if(h===r) return false;
  if(roomArea(h) >= roomArea(r)-1e-9) return false;
  const eps=0.02;
  for(const p of roomPts(h)){ if(!(roomContains(r,p) || ptOnRoomBoundary(r,p,eps))) return false; }
  const c=roomCentroid(h);
  return roomContains(r,c) || ptOnRoomBoundary(r,c,eps);
}
// mapa id→[subambientes]; cada hijo cuelga del contenedor más chico que lo contiene
function roomNesting(){
  const rooms=state.items.filter(it=>it.kind==='room');
  const holes=new Map(); for(const r of rooms) holes.set(r.id, []);
  for(const h of rooms){
    let parent=null;
    for(const r of rooms){ if(roomInside(h,r) && (!parent || roomArea(r)<roomArea(parent))) parent=r; }
    if(parent) holes.get(parent.id).push(h);
  }
  return holes;
}
function roomNetArea(r, holesArr){
  let a=roomArea(r); for(const h of holesArr) a-=roomArea(h); return Math.max(a,0);
}
// mejor punto para la etiqueta: centroide si cae en zona libre; si no, el punto
// interior (fuera de los huecos) más alejado de los bordes
function roomLabelPoint(it, holesArr){
  const c=roomCentroid(it);
  const inHole=p=>holesArr.some(h=>roomContains(h,p));
  if(roomContains(it,c) && !inHole(c)) return c;
  if(!holesArr.length) return c;
  const pts=roomPts(it); let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(const p of pts){ minX=Math.min(minX,p.x);minY=Math.min(minY,p.y);maxX=Math.max(maxX,p.x);maxY=Math.max(maxY,p.y); }
  const rings=[pts, ...holesArr.map(h=>roomPts(h))];
  let best=c, bestD=-1, N=14;
  for(let i=1;i<N;i++) for(let j=1;j<N;j++){
    const pt={x:minX+(maxX-minX)*i/N, y:minY+(maxY-minY)*j/N};
    if(!roomContains(it,pt) || inHole(pt)) continue;
    let dmin=Infinity;
    for(const ring of rings) for(let k=0;k<ring.length;k++) dmin=Math.min(dmin, distToSeg(pt,ring[k],ring[(k+1)%ring.length]));
    if(dmin>bestD){ bestD=dmin; best=pt; }
  }
  return best;
}

function bbox(){
  let xs=[], ys=[];
  for(const it of state.items){
    if(it.kind==='room'){ for(const q of roomPts(it)){ xs.push(q.x); ys.push(q.y); } }
    else if(it.kind==='line'){ it.points.forEach(p=>{xs.push(p.x);ys.push(p.y);}); }
    else if(it.kind==='opening'){ xs.push(it.x1,it.x2); ys.push(it.y1,it.y2); }
    else if(it.kind==='symbol'){ const s=SYMBOLS[it.sym]; xs.push(it.x-s.w/2,it.x+s.w/2); ys.push(it.y-s.h/2,it.y+s.h/2); }
  }
  if(!xs.length) return null;
  return {minX:Math.min(...xs), minY:Math.min(...ys), maxX:Math.max(...xs), maxY:Math.max(...ys)};
}
// bbox ampliado para incluir las cadenas de cota (si están visibles)
function drawingBounds(){
  const b=bbox(); if(!b) return null;
  if(layerHidden('cotas')) return b;
  const d=DIM_PAD;
  return {minX:b.minX-d, minY:b.minY-d, maxX:b.maxX+d, maxY:b.maxY+d};
}

// ----------------------------------------------------------------------------
//  Imán (snap a geometría existente: vértices y aristas)
// ----------------------------------------------------------------------------
function projPointSeg(p,a,b){
  const dx=b.x-a.x, dy=b.y-a.y; const L2=dx*dx+dy*dy;
  let t = L2? ((p.x-a.x)*dx+(p.y-a.y)*dy)/L2 : 0; t=Math.max(0,Math.min(1,t));
  const x=a.x+t*dx, y=a.y+t*dy;
  return {x,y,d:Math.hypot(p.x-x, p.y-y)};
}
// sobre una arista horizontal/vertical, mantené el punto en la línea pero
// redondeá la coordenada libre a la grilla (para conservar medidas prolijas)
function snapAlongEdge(pr,a,b){
  if(Math.abs(a.y-b.y)<1e-6) return {x:snap(pr.x), y:a.y};   // arista horizontal
  if(Math.abs(a.x-b.x)<1e-6) return {x:a.x, y:snap(pr.y)};   // arista vertical
  return {x:pr.x, y:pr.y};                                    // diagonal: proyección directa
}
function magnetVertices(){
  const v=[];
  for(const it of state.items){
    if(it.kind==='room' && !layerHidden('rooms')){
      v.push({x:it.x,y:it.y},{x:it.x+it.w,y:it.y},{x:it.x,y:it.y+it.h},{x:it.x+it.w,y:it.y+it.h});
    } else if(it.kind==='line' && !layerHidden(it.layer)){
      for(const p of it.points) v.push({x:p.x,y:p.y});
    } else if(it.kind==='opening' && !layerHidden('aberturas')){
      v.push({x:it.x1,y:it.y1},{x:it.x2,y:it.y2});
    }
  }
  if(ui.draft) for(const p of ui.draft.points) v.push({x:p.x,y:p.y});
  return v;
}
function magnetEdges(){
  const e=[];
  for(const it of state.items){
    if(it.kind==='room' && !layerHidden('rooms')){
      const x2=it.x+it.w, y2=it.y+it.h;
      e.push({a:{x:it.x,y:it.y}, b:{x:x2,y:it.y}}, {a:{x:x2,y:it.y}, b:{x:x2,y:y2}},
             {a:{x:x2,y:y2}, b:{x:it.x,y:y2}}, {a:{x:it.x,y:y2}, b:{x:it.x,y:it.y}});
    } else if(it.kind==='line' && !layerHidden(it.layer)){
      for(let j=1;j<it.points.length;j++) e.push({a:it.points[j-1], b:it.points[j]});
    }
  }
  return e;
}
function magnet(w){
  const m=svg.getScreenCTM(); const scale=(m&&m.a)?Math.abs(m.a):60;
  const tol=12/scale;                                   // ~12px de tolerancia
  let best=null, bd=tol;
  for(const v of magnetVertices()){ const d=Math.hypot(w.x-v.x, w.y-v.y); if(d<bd){ bd=d; best=v; } }
  if(best) return {x:best.x, y:best.y, kind:'vertex'};   // 1) vértice (prioridad)
  let be=null, bde=tol;
  for(const s of magnetEdges()){ const pr=projPointSeg(w,s.a,s.b);
    if(pr.d<bde){ bde=pr.d; be=snapAlongEdge(pr, s.a, s.b); } }
  if(be) return {x:be.x, y:be.y, kind:'edge'};           // 2) arista (proyección)
  // 3) intersección de la cuadrícula métrica (0,25 m) como objetivo magnético
  const gx=Math.round(w.x/GRID)*GRID, gy=Math.round(w.y/GRID)*GRID;
  if(Math.hypot(w.x-gx, w.y-gy) < tol) return {x:gx, y:gy, kind:'grid'};
  return {x:snap(w.x), y:snap(w.y), kind:'grid'};        // 4) grilla fina de snap (fallback)
}
const DRAW_TOOLS=new Set(['wall','pipe','room','roompoly','door','window']);
function snapForTool(w){
  return DRAW_TOOLS.has(ui.tool) ? magnet(w) : {x:snap(w.x), y:snap(w.y), kind:'grid'};
}

// ----------------------------------------------------------------------------
//  Render SVG
// ----------------------------------------------------------------------------
function setViewBox(){ svg.setAttribute('viewBox', `${view.minX} ${view.minY} ${view.w} ${view.h}`); }
function esc(s){ return String(s).replace(/[&<>]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])); }

function symbolMarkup(it, selected){
  const s = SYMBOLS[it.sym]; const col = LAYERS[s.layer].color;
  const x=it.x, y=it.y, w=s.w, h=s.h;
  let g = `<g transform="translate(${x} ${y})" stroke="${col}" fill="none" stroke-width="1.6" vector-effect="non-scaling-stroke">`;
  if(it.sym==='inodoro'){
    g+=`<rect x="${-w/2}" y="${h/2-0.18}" width="${w}" height="0.18" fill="#fff"/>`;
    g+=`<ellipse cx="0" cy="${-0.05}" rx="${w/2}" ry="${(h-0.18)/2}" fill="#fff"/>`;
  } else if(it.sym==='lavabo'||it.sym==='pileta'){
    g+=`<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="0.06" fill="#fff"/>`;
    g+=`<ellipse cx="0" cy="0" rx="${w*0.32}" ry="${h*0.3}"/>`;
  } else if(it.sym==='luzboca'){
    g+=`<circle cx="0" cy="0" r="${w/2}" fill="#fff"/><path d="M${-w/2} 0 L${w/2} 0 M0 ${-w/2} L0 ${w/2}"/>`;
  } else if(it.sym==='llave'){
    g+=`<circle cx="0" cy="0" r="${w/2}" fill="#fff"/><path d="M0 0 L${w*0.45} ${-w*0.45}"/>`;
  } else if(it.sym==='gasart'){
    g+=`<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="0.05" fill="#fff"/>`;
    g+=`<circle cx="${-w*0.18}" cy="${-h*0.15}" r="0.07"/><circle cx="${w*0.18}" cy="${-h*0.15}" r="0.07"/>`;
  }
  g+='</g>';
  if(selected) g+=`<rect x="${x-w/2-0.06}" y="${y-h/2-0.06}" width="${w+0.12}" height="${h+0.12}" fill="none" stroke="#2563eb" stroke-dasharray="3 3" stroke-width="1.4" vector-effect="non-scaling-stroke"/>`;
  return g;
}

// ---- Aberturas (puertas / ventanas) ----
function wallThicknessAt(pt){
  let best=null, bd=0.4;
  for(const it of state.items){ if(it.kind!=='line'||it.layer!=='muros') continue;
    for(let j=1;j<it.points.length;j++){ const d=distToSeg(pt,it.points[j-1],it.points[j]);
      if(d<bd){ bd=d; best=it.thickness||0.12; } } }
  return best!==null? best : ui.wallWidth;
}
// Muro más cercano a un punto (para encajar aberturas)
function nearestWallSeg(pt, maxDist){
  let best=null;
  for(const it of state.items){ if(it.kind!=='line'||it.layer!=='muros') continue;
    for(let j=1;j<it.points.length;j++){ const a=it.points[j-1], c=it.points[j];
      const d=distToSeg(pt,a,c);
      if(d<(maxDist||1.2) && (!best||d<best.d)) best={a,c,d,thickness:it.thickness||0.12};
    }
  }
  return best;
}
// Encaja una abertura sobre el muro: la alinea, le pone el espesor del muro
// y la corre para que no se meta en las esquinas (deja un margen en cada extremo)
function snapOpening(it){
  const mid={x:(it.x1+it.x2)/2, y:(it.y1+it.y2)/2};
  const w=Math.hypot(it.x2-it.x1, it.y2-it.y1)||0.8;
  const seg=nearestWallSeg(mid, 1.2); if(!seg) return false;
  const {a,c,thickness}=seg;
  const L=Math.hypot(c.x-a.x,c.y-a.y)||1, ux=(c.x-a.x)/L, uy=(c.y-a.y)/L;
  let t=(mid.x-a.x)*ux+(mid.y-a.y)*uy;          // proyección sobre el eje del muro
  const margin=Math.max(thickness,0.12)+0.02, half=w/2;
  const lo=margin+half, hi=L-margin-half;
  t = (lo<=hi) ? Math.max(lo, Math.min(hi, t)) : L/2;   // si no entra, centrar
  const cx=a.x+ux*t, cy=a.y+uy*t;
  it.x1=cx-ux*half; it.y1=cy-uy*half; it.x2=cx+ux*half; it.y2=cy+uy*half;
  it.thickness=thickness;
  return true;
}
// ¿el punto cae sobre una abertura? (para no escribir el ancho encima)
function nearOpening(x,y){
  for(const it of state.items){ if(it.kind!=='opening') continue;
    if(distToSeg({x,y},{x:it.x1,y:it.y1},{x:it.x2,y:it.y2}) < (it.thickness||0.12)/2+0.05) return true; }
  return false;
}
// posiciones repetidas para rotular el ancho (cm) a lo largo de cada muro
function wallWidthLabels(){
  const out=[];
  for(const it of state.items){ if(it.kind!=='line'||it.layer!=='muros') continue;
    const cm=String(Math.round((it.thickness||0.12)*100));
    for(let j=1;j<it.points.length;j++){ const a=it.points[j-1], c=it.points[j];
      const L=Math.hypot(c.x-a.x,c.y-a.y); if(L<0.5) continue;
      let ang=Math.atan2(c.y-a.y,c.x-a.x)*180/Math.PI; if(ang>90)ang-=180; if(ang<-90)ang+=180;
      const n=Math.max(1, Math.round(L/2.2));
      for(let k=0;k<n;k++){ const tt=(k+0.5)/n, x=a.x+(c.x-a.x)*tt, y=a.y+(c.y-a.y)*tt;
        if(!nearOpening(x,y)) out.push({x,y,ang,str:cm}); }
    }
  }
  return out;
}
function openingGeom(it){
  const p1={x:it.x1,y:it.y1}, p2={x:it.x2,y:it.y2};
  const w=Math.hypot(p2.x-p1.x,p2.y-p1.y)||0.001;
  const ux=(p2.x-p1.x)/w, uy=(p2.y-p1.y)/w; const nx=-uy, ny=ux;
  return {p1,p2,w,ux,uy,nx,ny,t:it.thickness||0.12};
}
function arcPath(cx,cy,a0,a1,r){
  let d=a1-a0; while(d>Math.PI)d-=2*Math.PI; while(d<-Math.PI)d+=2*Math.PI;
  const N=12; let pts='';
  for(let i=0;i<=N;i++){ const a=a0+d*i/N; pts+=(i?'L':'M')+(cx+Math.cos(a)*r)+' '+(cy+Math.sin(a)*r)+' '; }
  return pts;
}
function defaultSwing(it){
  const g=openingGeom(it); const b=bbox()||{minX:0,minY:0,maxX:0,maxY:0};
  const cx=(b.minX+b.maxX)/2, cy=(b.minY+b.maxY)/2;
  const hinge = it.hingeEnd===2? g.p2 : g.p1;
  return (g.nx*(cx-hinge.x)+g.ny*(cy-hinge.y))>=0 ? 1 : -1;
}
function arcPts(cx,cy,a0,a1,r){
  let d=a1-a0; while(d>Math.PI)d-=2*Math.PI; while(d<-Math.PI)d+=2*Math.PI;
  const a=[]; for(let i=0;i<=14;i++){ const an=a0+d*i/14; a.push([cx+Math.cos(an)*r, cy+Math.sin(an)*r]); }
  return a;
}
// Devuelve {gap:[4 puntos], strokes:[{pts,color,w,dash}]} según la familia del tipo
function openingPrimitives(it){
  const g=openingGeom(it); const {p1,p2,ux,uy,nx,ny,t,w}=g; const half=t/2;
  const fam=(OPENING_TYPES[otypeOf(it)]||OPENING_TYPES.puerta).family;
  const gap=[[p1.x+nx*half,p1.y+ny*half],[p2.x+nx*half,p2.y+ny*half],[p2.x-nx*half,p2.y-ny*half],[p1.x-nx*half,p1.y-ny*half]];
  const strokes=[];
  strokes.push({pts:[[p1.x+nx*half,p1.y+ny*half],[p1.x-nx*half,p1.y-ny*half]],color:'#2b2b2b',w:1.6});
  strokes.push({pts:[[p2.x+nx*half,p2.y+ny*half],[p2.x-nx*half,p2.y-ny*half]],color:'#2b2b2b',w:1.6});
  if(fam==='window'){
    strokes.push({pts:[[p1.x+nx*half,p1.y+ny*half],[p2.x+nx*half,p2.y+ny*half]],color:'#2b2b2b',w:1.4});
    strokes.push({pts:[[p1.x-nx*half,p1.y-ny*half],[p2.x-nx*half,p2.y-ny*half]],color:'#2b2b2b',w:1.4});
    strokes.push({pts:[[p1.x,p1.y],[p2.x,p2.y]],color:'#5b8bd6',w:1.2});
  } else if(fam==='opening'){
    strokes.push({pts:[[p1.x,p1.y],[p2.x,p2.y]],color:'#9aa0a6',w:1.0,dash:[5,4]});
  } else if(fam==='slide'){
    const o=half*0.5, mx=(p1.x+p2.x)/2, my=(p1.y+p2.y)/2;
    strokes.push({pts:[[p1.x+nx*o,p1.y+ny*o],[mx+ux*0.12+nx*o, my+uy*0.12+ny*o]],color:'#2b2b2b',w:2.6});
    strokes.push({pts:[[p2.x-nx*o,p2.y-ny*o],[mx-ux*0.12-nx*o, my-uy*0.12-ny*o]],color:'#2b2b2b',w:2.6});
  } else if(fam==='double'){
    const sgn=it.swing||1, r=w/2, a1=Math.atan2(ny*sgn,nx*sgn);
    strokes.push({pts:arcPts(p1.x,p1.y, Math.atan2(uy,ux), a1, r),color:'#777',w:1.0});
    strokes.push({pts:[[p1.x,p1.y],[p1.x+Math.cos(a1)*r,p1.y+Math.sin(a1)*r]],color:'#2b2b2b',w:2});
    strokes.push({pts:arcPts(p2.x,p2.y, Math.atan2(-uy,-ux), a1, r),color:'#777',w:1.0});
    strokes.push({pts:[[p2.x,p2.y],[p2.x+Math.cos(a1)*r,p2.y+Math.sin(a1)*r]],color:'#2b2b2b',w:2});
  } else { // swing (batiente simple)
    const sgn=it.swing||1; const hinge=it.hingeEnd===2?p2:p1, other=it.hingeEnd===2?p1:p2;
    const a0=Math.atan2(other.y-hinge.y,other.x-hinge.x), a1=Math.atan2(ny*sgn,nx*sgn);
    strokes.push({pts:arcPts(hinge.x,hinge.y,a0,a1,w),color:'#777',w:1.1});
    strokes.push({pts:[[hinge.x,hinge.y],[hinge.x+Math.cos(a1)*w,hinge.y+Math.sin(a1)*w]],color:'#2b2b2b',w:2});
  }
  return {gap, strokes};
}
function openingMarkup(it, selected){
  const {gap,strokes}=openingPrimitives(it); let s='';
  s+=`<polygon points="${gap.map(p=>p[0]+','+p[1]).join(' ')}" fill="#ffffff" stroke="none"/>`;
  for(const st of strokes){
    const d=st.pts.map((p,i)=>(i?'L':'M')+p[0]+' '+p[1]).join(' ');
    const dash=st.dash?`stroke-dasharray="${st.dash.join(' ')}"`:'';
    s+=`<path d="${d}" fill="none" stroke="${st.color}" stroke-width="${st.w}" ${dash} stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
  }
  if(selected){ const g=openingGeom(it);
    s+=`<line x1="${g.p1.x}" y1="${g.p1.y}" x2="${g.p2.x}" y2="${g.p2.y}" stroke="#2563eb" stroke-width="2.5" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>`;
  }
  return s;
}

function liveLabel(x,y,txt,ang){
  const rot = ang? `transform="rotate(${ang} ${x} ${y})"` : '';
  return `<text x="${x}" y="${y}" font-size="0.34" text-anchor="middle" dominant-baseline="middle"
    fill="#1d4ed8" font-weight="700" stroke="#ffffff" stroke-width="0.12" style="paint-order:stroke" ${rot}>${txt}</text>`;
}

function render(){
  setViewBox();
  let s = '';
  // patrón de grilla
  s += `<defs><pattern id="grid" width="${GRID*4}" height="${GRID*4}" patternUnits="userSpaceOnUse">
        <rect width="${GRID*4}" height="${GRID*4}" fill="#fbfbfc"/>
        <path d="M ${GRID*4} 0 L 0 0 0 ${GRID*4}" fill="none" stroke="#e7e9ee" stroke-width="0.8" vector-effect="non-scaling-stroke"/>
        </pattern>
        <pattern id="grid2" width="1" height="1" patternUnits="userSpaceOnUse">
        <path d="M 1 0 L 0 0 0 1" fill="none" stroke="#d7dae1" stroke-width="1" vector-effect="non-scaling-stroke"/>
        </pattern></defs>`;
  s += `<rect x="${view.minX}" y="${view.minY}" width="${view.w}" height="${view.h}" fill="url(#grid)"/>`;
  s += `<rect x="${view.minX}" y="${view.minY}" width="${view.w}" height="${view.h}" fill="url(#grid2)"/>`;

  // ambientes (fill) primero — restan sus subambientes (huecos, relleno evenodd)
  const nesting = roomNesting();
  for(const it of state.items){
    if(it.kind!=='room') continue;
    if(layerHidden('rooms')) continue;
    const sel = it.id===ui.sel;
    const holesArr = nesting.get(it.id) || [];
    let d = roomPts(it).map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join(' ')+' Z';
    for(const h of holesArr) d += ' ' + roomPts(h).map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join(' ') + ' Z';
    s += `<path d="${d}" fill-rule="evenodd" fill="#e8e4c4" fill-opacity="0.55"
            stroke="${sel?'#2563eb':'#bdb98f'}" stroke-width="${sel?2:1}" vector-effect="non-scaling-stroke"/>`;
    const c=roomLabelPoint(it, holesArr), area=roomNetArea(it, holesArr);
    s += `<text x="${c.x}" y="${c.y-0.05}" font-size="0.42" text-anchor="middle" fill="#3a3a32" font-weight="700">${esc(it.name)}</text>`;
    s += `<text x="${c.x}" y="${c.y+0.45}" font-size="0.33" text-anchor="middle" fill="#5a5a4e">${area.toFixed(2)} m²</text>`;
  }
  // muros: bordes oscuros gruesos + relleno gris claro; vértices macizos
  const muros = state.items.filter(it=>it.kind==='line' && it.layer==='muros');
  if(!layerHidden('muros')){
    // 1) base oscura (bordes + nudos de esquina, extremos cuadrados)
    for(const it of muros){ const T=it.thickness||0.12;
      const d=it.points.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join(' ');
      s+=`<path d="${d}" fill="none" stroke="${it.id===ui.sel?'#2f5fc0':'#3a342c'}" stroke-width="${T}" stroke-linejoin="miter" stroke-linecap="square" stroke-miterlimit="8"/>`;
    }
    // 2) relleno gris (cap butt: deja los vértices macizos oscuros)
    for(const it of muros){ const T=it.thickness||0.12; const edge=Math.min(Math.max(T*0.22,0.018),0.03); const gw=Math.max(T-2*edge,0.008);
      const d=it.points.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join(' ');
      s+=`<path d="${d}" fill="none" stroke="${it.id===ui.sel?'#dbe6fb':'#c7c1b5'}" stroke-width="${gw}" stroke-linejoin="miter" stroke-linecap="butt"/>`;
    }
    // selección
    const selw=muros.find(it=>it.id===ui.sel);
    if(selw){ const d=selw.points.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join(' ');
      s+=`<path d="${d}" fill="none" stroke="#2f5fc0" stroke-width="1.2" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>`;
      selw.points.forEach(p=> s+=`<circle cx="${p.x}" cy="${p.y}" r="0.09" fill="#fff" stroke="#2f5fc0" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`);
    }
  }
  // cañerías (líneas finas)
  for(const it of state.items){
    if(it.kind!=='line' || it.layer==='muros') continue;
    if(layerHidden(it.layer)) continue;
    const L = LAYERS[it.layer]; const sel = it.id===ui.sel;
    const d = it.points.map((p,i)=> (i?'L':'M')+p.x+' '+p.y).join(' ');
    const dash = L.dash? `stroke-dasharray="${L.dash.join(' ')}"`:'';
    s += `<path d="${d}" fill="none" stroke="${L.color}" stroke-width="${sel?L.width+2:L.width}" ${dash}
            stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
    if(sel) it.points.forEach(p=> s+=`<circle cx="${p.x}" cy="${p.y}" r="0.09" fill="#fff" stroke="#2563eb" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`);
  }
  // símbolos
  for(const it of state.items){
    if(it.kind!=='symbol') continue;
    if(layerHidden(SYMBOLS[it.sym].layer)) continue;
    s += symbolMarkup(it, it.id===ui.sel);
  }
  // aberturas (puertas/ventanas)
  for(const it of state.items){
    if(it.kind!=='opening' || layerHidden('aberturas')) continue;
    s += openingMarkup(it, it.id===ui.sel);
  }
  // rótulo de ancho de muro (cm) repetido, por encima de las aberturas
  if(!layerHidden('muros') && !layerHidden('cotas')){
    for(const lb of wallWidthLabels())
      s+=`<text x="${lb.x}" y="${lb.y}" font-size="0.16" text-anchor="middle" dominant-baseline="middle" fill="#3a342c" transform="rotate(${lb.ang} ${lb.x} ${lb.y})">${lb.str}</text>`;
  }
  // cotas encadenadas
  if(!layerHidden('cotas')){
    const dims=computeDimensions();
    for(const L of dims.lines)
      s+=`<line x1="${L[0]}" y1="${L[1]}" x2="${L[2]}" y2="${L[3]}" stroke="#138a5e" stroke-width="1" vector-effect="non-scaling-stroke"/>`;
    for(const t of dims.texts){
      const rot = t.ang? `transform="rotate(${t.ang} ${t.x} ${t.y})"` : '';
      const fs = t.big? 0.3 : 0.25; const fw = t.big? 'font-weight="700"' : '';
      s+=`<text x="${t.x}" y="${t.y}" font-size="${fs}" text-anchor="middle" dominant-baseline="middle" fill="#0e6b48" ${fw} ${rot}>${t.str}</text>`;
    }
  }
  // borrador en curso
  if(ui.draft){
    const L = LAYERS[ui.draft.layer];
    const pts = ui.draft.points.concat([ui.mouse]);
    const d = pts.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join(' ');
    if(ui.draft.layer==='muros'){
      s += `<path d="${d}" fill="none" stroke="#3a342c" stroke-width="${ui.wallWidth}" stroke-linejoin="miter"
              stroke-linecap="square" opacity="0.4"/>`;
    }
    s += `<path d="${d}" fill="none" stroke="${L.color}" stroke-width="${L.width}" stroke-dasharray="4 3"
            stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" opacity="0.85"/>`;
    ui.draft.points.forEach(p=> s+=`<circle cx="${p.x}" cy="${p.y}" r="0.08" fill="${L.color}"/>`);
    const last=ui.draft.points[ui.draft.points.length-1];
    if(last){
      const seg=dist(last,ui.mouse);
      const mx=(last.x+ui.mouse.x)/2, my=(last.y+ui.mouse.y)/2;
      const len=Math.hypot(ui.mouse.x-last.x, ui.mouse.y-last.y)||1;
      const ox=-(ui.mouse.y-last.y)/len*0.3, oy=(ui.mouse.x-last.x)/len*0.3;
      if(seg>0.02) s+=liveLabel(mx+ox, my+oy, seg.toFixed(2)+' m');
      if(ui.draft.points.length>1) s+=liveLabel(ui.mouse.x, ui.mouse.y-0.45, 'Σ '+(polyLen(ui.draft.points)+seg).toFixed(2)+' m');
    }
  }
  // borrador de ambiente
  if(ui.roomDraft){
    const r=ui.roomDraft;
    const rx=Math.min(r.x0,r.x1), ry=Math.min(r.y0,r.y1), rw=Math.abs(r.x1-r.x0), rh=Math.abs(r.y1-r.y0);
    s += `<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}"
            fill="#e8e4c4" fill-opacity="0.4" stroke="#2563eb" stroke-dasharray="4 3" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
    if(rw>0.03) s+=liveLabel(rx+rw/2, ry-0.28, rw.toFixed(2)+' m');
    if(rh>0.03) s+=liveLabel(rx-0.28, ry+rh/2, rh.toFixed(2)+' m', -90);
    if(rw>0.03 && rh>0.03) s+=liveLabel(rx+rw/2, ry+rh/2, (rw*rh).toFixed(2)+' m²');
  }
  // borrador de ambiente poligonal (cóncavo)
  if(ui.roomPoly && ui.roomPoly.length){
    const pts=ui.roomPoly.concat([ui.mouse]);
    const d=pts.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join(' ');
    s += `<path d="${d} Z" fill="#e8e4c4" fill-opacity="0.28" stroke="#2563eb"
            stroke-dasharray="4 3" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
    ui.roomPoly.forEach(p=> s+=`<circle cx="${p.x}" cy="${p.y}" r="0.08" fill="#2563eb"/>`);
    const ar=roomArea({poly:pts});
    if(ar>0.02){ const c=roomCentroid({poly:pts}); s+=liveLabel(c.x, c.y, ar.toFixed(2)+' m²'); }
    const last=ui.roomPoly[ui.roomPoly.length-1];
    if(last){ const seg=dist(last,ui.mouse); const mx=(last.x+ui.mouse.x)/2, my=(last.y+ui.mouse.y)/2;
      if(seg>0.02) s+=liveLabel(mx, my-0.25, seg.toFixed(2)+' m'); }
  }
  // borrador de abertura
  if(ui.openDraft){
    const o=ui.openDraft;
    if(Math.hypot(o.x2-o.x1,o.y2-o.y1)>=0.05){
      const tmp={kind:'opening', sub:o.sub, x1:o.x1,y1:o.y1,x2:o.x2,y2:o.y2,
        thickness:wallThicknessAt({x:o.x1,y:o.y1}), hingeEnd:(ui.doorHand==='der'?2:1), swing:1};
      if(o.sub==='door'){ const base=defaultSwing(tmp); tmp.swing=(ui.doorSwing==='afuera')?-base:base; }
      s += openingMarkup(tmp, false);
      const wd=Math.hypot(o.x2-o.x1,o.y2-o.y1);
      s += liveLabel((o.x1+o.x2)/2, (o.y1+o.y2)/2-0.35, wd.toFixed(2)+' m');
    }
  }
  // cursor snap — el marcador cambia según a qué se imanta
  if(ui.snapKind==='vertex'){
    s += `<rect x="${ui.mouse.x-0.1}" y="${ui.mouse.y-0.1}" width="0.2" height="0.2" fill="none" stroke="#e0532f" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
  } else if(ui.snapKind==='edge'){
    s += `<circle cx="${ui.mouse.x}" cy="${ui.mouse.y}" r="0.1" fill="none" stroke="#e0a72f" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
  } else {
    s += `<circle cx="${ui.mouse.x}" cy="${ui.mouse.y}" r="0.07" fill="none" stroke="#2563eb" stroke-width="1.2" vector-effect="non-scaling-stroke"/>`;
  }
  svg.innerHTML = s;
}

// Cotas encadenadas en los 4 lados (segmentos + total), tipo plano de arquitectura
const DIM_OFF1=0.55, DIM_OFF2=1.15, DIM_PAD=1.7;  // separación cadenas / margen total
function computeDimensions(){
  const walls=state.items.filter(it=>it.kind==='line'&&it.layer==='muros');
  if(!walls.length) return {lines:[],texts:[]};
  const filo = (ui.dimMode==='filo');
  // quiebres (ticks) + extremos exteriores del contorno
  const xb=[], yb=[];
  let exMinX=Infinity, exMaxX=-Infinity, exMinY=Infinity, exMaxY=-Infinity;
  for(const it of walls){ const T=it.thickness||0.12, h=T/2;
    for(let j=1;j<it.points.length;j++){ const a=it.points[j-1], c=it.points[j];
      const dx=Math.abs(c.x-a.x), dy=Math.abs(c.y-a.y); if(dx<0.03&&dy<0.03) continue;
      const x=(a.x+c.x)/2, y=(a.y+c.y)/2;
      const xlo=Math.min(a.x,c.x), xhi=Math.max(a.x,c.x), ylo=Math.min(a.y,c.y), yhi=Math.max(a.y,c.y);
      if(dx<0.03){ // muro vertical
        xb.push(filo? x-h : x, filo? x+h : x);
        exMinX=Math.min(exMinX, filo?x-h:x); exMaxX=Math.max(exMaxX, filo?x+h:x);
        exMinY=Math.min(exMinY, filo?ylo-h:ylo); exMaxY=Math.max(exMaxY, filo?yhi+h:yhi);
      } else if(dy<0.03){ // muro horizontal
        yb.push(filo? y-h : y, filo? y+h : y);
        exMinY=Math.min(exMinY, filo?y-h:y); exMaxY=Math.max(exMaxY, filo?y+h:y);
        exMinX=Math.min(exMinX, filo?xlo-h:xlo); exMaxX=Math.max(exMaxX, filo?xhi+h:xhi);
      }
    }
  }
  if(!isFinite(exMinX)) return {lines:[],texts:[]};
  // sembrar SIEMPRE los extremos exteriores (para que no falte la cota del contorno)
  xb.push(exMinX, exMaxX); yb.push(exMinY, exMaxY);
  const uniq=arr=>{ const s=[...arr].sort((a,c)=>a-c), o=[]; for(const v of s){ if(!o.length||Math.abs(v-o[o.length-1])>0.025) o.push(v); } return o; };
  const xa=uniq(xb), ya=uniq(yb);
  const lines=[], texts=[]; const tk=0.13, ext=0.18;
  const chainH=(yL, arr, edgeY, sgn)=>{
    if(arr.length<2) return;
    lines.push([arr[0],yL, arr[arr.length-1],yL]);
    for(const x of arr){ lines.push([x,edgeY, x,yL+sgn*ext]); lines.push([x-tk,yL-tk, x+tk,yL+tk]); }
    for(let i=1;i<arr.length;i++){ const d=arr[i]-arr[i-1]; if(d<0.30) continue;
      texts.push({x:(arr[i-1]+arr[i])/2, y:yL+sgn*0.27, ang:0, str:d.toFixed(2)}); }
  };
  const chainV=(xL, arr, edgeX, sgn)=>{
    if(arr.length<2) return;
    lines.push([xL,arr[0], xL,arr[arr.length-1]]);
    for(const y of arr){ lines.push([edgeX,y, xL+sgn*ext,y]); lines.push([xL-tk,y-tk, xL+tk,y+tk]); }
    for(let i=1;i<arr.length;i++){ const d=arr[i]-arr[i-1]; if(d<0.30) continue;
      texts.push({x:xL+sgn*0.27, y:(arr[i-1]+arr[i])/2, ang:-90, str:d.toFixed(2)}); }
  };
  const totH=(yL, a0, a1, sgn)=>{ lines.push([a0,yL,a1,yL]);
    lines.push([a0-tk,yL-tk,a0+tk,yL+tk]); lines.push([a1-tk,yL-tk,a1+tk,yL+tk]);
    texts.push({x:(a0+a1)/2, y:yL+sgn*0.27, ang:0, str:(a1-a0).toFixed(2), big:true}); };
  const totV=(xL, a0, a1, sgn)=>{ lines.push([xL,a0,xL,a1]);
    lines.push([xL-tk,a0-tk,xL+tk,a0+tk]); lines.push([xL-tk,a1-tk,xL+tk,a1+tk]);
    texts.push({x:xL+sgn*0.27, y:(a0+a1)/2, ang:-90, str:(a1-a0).toFixed(2), big:true}); };
  // abajo / arriba: ticks en xa, posicionadas en los extremos Y exteriores
  if(xa.length>=2){
    chainH(exMaxY+DIM_OFF1, xa, exMaxY, +1);  if(xa.length>2) totH(exMaxY+DIM_OFF2, xa[0], xa[xa.length-1], +1);
    chainH(exMinY-DIM_OFF1, xa, exMinY, -1);  if(xa.length>2) totH(exMinY-DIM_OFF2, xa[0], xa[xa.length-1], -1);
  }
  // izquierda / derecha: ticks en ya, posicionadas en los extremos X exteriores
  if(ya.length>=2){
    chainV(exMinX-DIM_OFF1, ya, exMinX, -1);  if(ya.length>2) totV(exMinX-DIM_OFF2, ya[0], ya[ya.length-1], -1);
    chainV(exMaxX+DIM_OFF1, ya, exMaxX, +1);  if(ya.length>2) totV(exMaxX+DIM_OFF2, ya[0], ya[ya.length-1], +1);
  }
  return {lines, texts};
}

let HIDDEN = {};
function layerHidden(key){ return HIDDEN[key]===true; }

// ----------------------------------------------------------------------------
//  Cómputo
// ----------------------------------------------------------------------------
function compute(){
  let totalArea=0, wall=0, doors=0, windows=0, vanos=0; const pipe={agua:0,gas:0,luz:0,cloaca:0};
  const nesting=roomNesting();
  for(const it of state.items){
    if(it.kind==='room') totalArea+=roomNetArea(it, nesting.get(it.id)||[]);
    else if(it.kind==='opening'){ const cat=(OPENING_TYPES[otypeOf(it)]||{}).cat;
      if(cat==='ventana') windows++; else if(cat==='vano') vanos++; else doors++; }
    else if(it.kind==='line'){
      const L=polyLen(it.points);
      if(it.layer==='muros') wall+=L; else if(pipe[it.layer]!==undefined) pipe[it.layer]+=L;
    }
  }
  return {totalArea, wall, pipe, doors, windows, vanos};
}
function renderQuantities(){
  const q=compute();
  let h=`<div class="qty"><span>Superficie total</span><b>${q.totalArea.toFixed(2)} m²</b></div>`;
  h+=`<div class="qty"><span><span class="swatch" style="background:${LAYERS.muros.color}"></span> Muros</span><b>${q.wall.toFixed(2)} m</b></div>`;
  for(const k of ['agua','gas','luz','cloaca'])
    h+=`<div class="qty"><span><span class="swatch" style="background:${LAYERS[k].color}"></span> ${LAYERS[k].name}</span><b>${q.pipe[k].toFixed(2)} m</b></div>`;
  h+=`<div class="qty"><span>Puertas</span><b>${q.doors}</b></div>`;
  h+=`<div class="qty"><span>Ventanas</span><b>${q.windows}</b></div>`;
  if(q.vanos) h+=`<div class="qty"><span>Vanos / arcadas</span><b>${q.vanos}</b></div>`;
  // planilla de aberturas agrupada
  const grp={};
  for(const it of state.items){ if(it.kind!=='opening') continue;
    const ot=otypeOf(it); const wd=Math.hypot(it.x2-it.x1,it.y2-it.y1); const ah=it.alto||OPENING_TYPES[ot].h;
    const key=ot+'|'+wd.toFixed(2)+'x'+ah.toFixed(2);
    grp[key]=grp[key]||{name:OPENING_TYPES[ot].name, dim:wd.toFixed(2)+'×'+ah.toFixed(2), n:0}; grp[key].n++;
  }
  const keys=Object.keys(grp);
  if(keys.length){
    h+=`<div style="margin-top:8px;font-size:11px;color:var(--muted)">PLANILLA DE ABERTURAS</div>`;
    for(const k of keys) h+=`<div class="qty"><span>${grp[k].name} ${grp[k].dim}</span><b>×${grp[k].n}</b></div>`;
  }
  document.getElementById('quantities').innerHTML=h;
}

// ----------------------------------------------------------------------------
//  Paneles UI
// ----------------------------------------------------------------------------
function buildToolbars(){
  const pt=document.getElementById('pipeTools');
  for(const k of ['agua','gas','luz','cloaca']){
    const b=document.createElement('button'); b.className='tool'; b.dataset.tool='pipe'; b.dataset.layer=k;
    b.innerHTML=`<span class="swatch" style="background:${LAYERS[k].color}"></span>${LAYERS[k].name}`;
    pt.appendChild(b);
  }
  const st=document.getElementById('symbolTools');
  for(const k in SYMBOLS){
    const b=document.createElement('button'); b.className='tool'; b.dataset.tool='symbol'; b.dataset.sym=k;
    b.dataset.fam=SYMBOLS[k].fam||'otros'; b.dataset.label=SYMBOLS[k].name;
    b.textContent=SYMBOLS[k].name; b.title='Artefacto: '+SYMBOLS[k].name;
    st.appendChild(b);
  }
  if(window.buildLibraryFamilies) window.buildLibraryFamilies();
}
function buildLayersPanel(){
  const box=document.getElementById('layers'); box.innerHTML='';
  const rows=[['rooms','Ambientes','#bdb98f'],['muros','Muros',LAYERS.muros.color],
    ['aberturas','Aberturas','#444'],['cotas','Cotas','#138a5e'],
    ['agua','Agua',LAYERS.agua.color],['gas','Gas',LAYERS.gas.color],
    ['luz','Electricidad',LAYERS.luz.color],['cloaca','Cloaca',LAYERS.cloaca.color]];
  for(const [k,label,col] of rows){
    const row=document.createElement('label'); row.className='layer-row';
    row.innerHTML=`<input type="checkbox" ${HIDDEN[k]?'':'checked'}>
      <span class="swatch" style="background:${col}"></span><span>${label}</span>`;
    row.querySelector('input').addEventListener('change',e=>{ HIDDEN[k]=!e.target.checked; persist(); render(); });
    box.appendChild(row);
  }
}
function renderProps(){
  const el=document.getElementById('props');
  const it=state.items.find(i=>i.id===ui.sel);
  if(!it){ el.innerHTML='<span style="color:var(--muted)">Nada seleccionado.</span>'; return; }
  if(it.kind==='room'){
    if(it.poly){
      el.innerHTML=`<div class="field"><label>Nombre del ambiente</label><input id="pName" value="${esc(it.name)}"></div>
        <div class="qty"><span>Tipo</span><b>Poligonal</b></div>
        <div class="qty"><span>Vértices</span><b>${it.poly.length}</b></div>
        <div class="qty"><span>Superficie</span><b>${roomArea(it).toFixed(2)} m²</b></div>`;
      const nmp=document.getElementById('pName');
      nmp.addEventListener('focus',pushHistory,{once:true});
      nmp.addEventListener('input',e=>{it.name=e.target.value; persist(); render();});
    } else {
      el.innerHTML=`<div class="field"><label>Nombre del ambiente</label><input id="pName" value="${esc(it.name)}"></div>
        <div class="field"><label>Ancho (m)</label><input id="pW" type="number" step="0.05" min="0.1" value="${it.w.toFixed(2)}"></div>
        <div class="field"><label>Largo (m)</label><input id="pH" type="number" step="0.05" min="0.1" value="${it.h.toFixed(2)}"></div>
        <div class="qty"><span>Superficie</span><b>${(it.w*it.h).toFixed(2)} m²</b></div>`;
      const nm=document.getElementById('pName');
      nm.addEventListener('focus',pushHistory,{once:true});
      nm.addEventListener('input',e=>{it.name=e.target.value; persist(); render();});
      const onDim=()=>{ const w=parseFloat(document.getElementById('pW').value), hh=parseFloat(document.getElementById('pH').value);
        if(w>0&&hh>0){ pushHistory(); it.w=w; it.h=hh; persist(); render(); renderQuantities(); renderProps(); } };
      document.getElementById('pW').addEventListener('change',onDim);
      document.getElementById('pH').addEventListener('change',onDim);
    }
  } else if(it.kind==='line'){
    let h=`<div class="qty"><span>Capa</span><b>${LAYERS[it.layer].name}</b></div>`;
    if(it.points.length===2)
      h+=`<div class="field"><label>Longitud (m)</label><input id="pLen" type="number" step="0.05" min="0.05" value="${polyLen(it.points).toFixed(2)}"></div>`;
    else
      h+=`<div class="qty"><span>Longitud</span><b>${polyLen(it.points).toFixed(2)} m</b></div>`;
    h+=`<div class="qty"><span>Vértices</span><b>${it.points.length}</b></div>`;
    if(it.layer==='muros'){
      const opts=[0.08,0.10,0.12,0.15,0.18,0.20,0.30].map(v=>
        `<option value="${v}" ${Math.abs((it.thickness||0.12)-v)<0.001?'selected':''}>${Math.round(v*100)} cm</option>`).join('');
      h+=`<div class="field"><label>Espesor</label><select id="pThick">${opts}</select></div>`;
    }
    el.innerHTML=h;
    const pl=document.getElementById('pLen');
    if(pl) pl.addEventListener('change',e=>{ const L=parseFloat(e.target.value); if(L>0){ pushHistory();
      const a=it.points[0], b=it.points[1]; const cur=dist(a,b)||1; const ux=(b.x-a.x)/cur, uy=(b.y-a.y)/cur;
      b.x=a.x+ux*L; b.y=a.y+uy*L; persist(); render(); renderQuantities(); renderProps(); } });
    const pt=document.getElementById('pThick');
    if(pt) pt.addEventListener('change',e=>{ pushHistory(); it.thickness=parseFloat(e.target.value); persist(); render(); });
  } else if(it.kind==='opening'){
    const ot=otypeOf(it); const T=OPENING_TYPES[ot]; const wd=Math.hypot(it.x2-it.x1,it.y2-it.y1);
    const opts=Object.keys(OPENING_TYPES).map(k=>`<option value="${k}" ${k===ot?'selected':''}>${OPENING_TYPES[k].name}</option>`).join('');
    let h=`<div class="field"><label>Tipo</label><select id="pType">${opts}</select></div>
      <div class="field"><label>Ancho (m)</label><input id="pOW" type="number" step="0.05" min="0.1" value="${wd.toFixed(2)}"></div>
      <div class="field"><label>Alto (m)</label><input id="pOH" type="number" step="0.05" min="0.1" value="${(it.alto!=null?it.alto:T.h).toFixed(2)}"></div>
      <div class="field"><label>Antepecho (m)</label><input id="pOS" type="number" step="0.05" min="0" value="${(it.antepecho!=null?it.antepecho:T.sill).toFixed(2)}"></div>`;
    if(T.family==='swing'||T.family==='double'){
      h+=`<button class="btn" id="pHinge" style="margin:6px 6px 0 0">↔ Bisagra</button>
          <button class="btn" id="pSwing" style="margin:6px 0 0 0">↕ Apertura</button>`;
    }
    el.innerHTML=h;
    document.getElementById('pType').addEventListener('change',e=>{ pushHistory();
      const k=e.target.value; it.otype=k; const NT=OPENING_TYPES[k];
      if((NT.family==='swing'||NT.family==='double') && it.hingeEnd==null){ it.hingeEnd=1; it.swing=defaultSwing(it); }
      persist(); render(); renderQuantities(); renderProps();
    });
    document.getElementById('pOW').addEventListener('change',()=>{ const nw=parseFloat(document.getElementById('pOW').value);
      if(nw>0){ pushHistory(); const a={x:it.x1,y:it.y1}, b={x:it.x2,y:it.y2}; const cur=Math.hypot(b.x-a.x,b.y-a.y)||1;
        const ux=(b.x-a.x)/cur, uy=(b.y-a.y)/cur; it.x2=a.x+ux*nw; it.y2=a.y+uy*nw; snapOpening(it); persist(); render(); renderQuantities(); renderProps(); } });
    document.getElementById('pOH').addEventListener('change',e=>{ pushHistory(); it.alto=parseFloat(e.target.value)||T.h; persist(); renderQuantities(); });
    document.getElementById('pOS').addEventListener('change',e=>{ pushHistory(); it.antepecho=parseFloat(e.target.value)||0; persist(); renderQuantities(); });
    const hb=document.getElementById('pHinge'); if(hb) hb.onclick=()=>{ pushHistory(); it.hingeEnd=it.hingeEnd===2?1:2; persist(); render(); };
    const sb=document.getElementById('pSwing'); if(sb) sb.onclick=()=>{ pushHistory(); it.swing=(it.swing||1)*-1; persist(); render(); };
  } else if(it.kind==='symbol'){
    el.innerHTML=`<div class="qty"><span>Símbolo</span><b>${SYMBOLS[it.sym].name}</b></div>
      <div class="qty"><span>Capa</span><b>${LAYERS[SYMBOLS[it.sym].layer].name}</b></div>`;
  }
}

// ----------------------------------------------------------------------------
//  Selección de herramienta
// ----------------------------------------------------------------------------
function setTool(tool, layer, sym){
  cancelDraft();
  ui.tool=tool; ui.layer=layer||ui.layer; ui.sym=sym||null;
  document.querySelectorAll('button.tool').forEach(b=>{
    let on=false;
    if(b.dataset.tool===tool){
      if(tool==='pipe') on=(b.dataset.layer===ui.layer);
      else if(tool==='symbol') on=(b.dataset.sym===ui.sym);
      else on=true;
    }
    b.classList.toggle('active',on);
  });
  svg.style.cursor = tool==='select'?'default':'crosshair';
}
document.querySelectorAll('header').forEach(()=>{});
document.addEventListener('click',e=>{
  const b=e.target.closest('button.tool'); if(!b) return;
  setTool(b.dataset.tool, b.dataset.layer, b.dataset.sym);
});

// ----------------------------------------------------------------------------
//  Interacción del lienzo
// ----------------------------------------------------------------------------
function cancelDraft(){ ui.draft=null; ui.roomDraft=null; ui.roomPoly=null; render(); }
function commitRoomPoly(){
  if(ui.roomPoly && ui.roomPoly.length>=3){
    pushHistory();
    state.items.push({id:uid(), kind:'room', poly:ui.roomPoly.map(p=>({x:p.x,y:p.y})), name:'Local '+(ui.nextRoom++)});
    persist(); renderQuantities();
  }
  ui.roomPoly=null;
  document.getElementById('statLen').textContent='';
  render();
}
function commitDraft(){
  if(ui.draft && ui.draft.points.length>=2){
    pushHistory();
    const item={id:uid(), kind:'line', layer:ui.draft.layer, points:ui.draft.points};
    if(ui.draft.layer==='muros') item.thickness=ui.wallWidth;
    state.items.push(item);
    persist(); renderQuantities();
  }
  ui.draft=null; render();
}

svg.addEventListener('mousedown', e=>{
  if(e.button===1){ // pan con botón central
    ui.pan={sx:e.clientX, sy:e.clientY, vx:view.minX, vy:view.minY}; e.preventDefault(); return;
  }
  if(e.button!==0) return;
  const w=toWorld(e); const sp=snapForTool(w); const p={x:sp.x, y:sp.y};

  if(ui.tool==='select'){
    const hit=hitTest(w);
    ui.sel=hit?hit.id:null;
    if(hit){ ui.drag={id:hit.id, last:p, moved:false}; }
    renderProps(); render(); return;
  }
  if(ui.tool==='room'){ ui.roomDraft={x0:p.x,y0:p.y,x1:p.x,y1:p.y}; return; }
  if(ui.tool==='roompoly'){ if(!ui.roomPoly) ui.roomPoly=[]; ui.roomPoly.push(p); render(); return; }
  if(ui.tool==='door'||ui.tool==='window'){ ui.openDraft={sub:ui.tool, x1:p.x,y1:p.y,x2:p.x,y2:p.y}; return; }
  if(ui.tool==='symbol'){
    pushHistory();
    state.items.push({id:uid(), kind:'symbol', sym:ui.sym, x:p.x, y:p.y});
    persist(); render(); return;
  }
  if(ui.tool==='wall'||ui.tool==='pipe'){
    const layer = ui.tool==='wall'?'muros':ui.layer;
    if(!ui.draft) ui.draft={layer, points:[]};
    ui.draft.points.push(p); render(); return;
  }
});

svg.addEventListener('mousemove', e=>{
  const w=toWorld(e); const sp=snapForTool(w); ui.mouse={x:sp.x, y:sp.y}; ui.snapKind=sp.kind;
  document.getElementById('statCoord').textContent=`x: ${ui.mouse.x.toFixed(2)} m · y: ${ui.mouse.y.toFixed(2)} m`;

  if(ui.pan){
    const m=svg.getScreenCTM();
    view.minX = ui.pan.vx - (e.clientX-ui.pan.sx)/m.a;
    view.minY = ui.pan.vy - (e.clientY-ui.pan.sy)/m.d;
    setViewBox(); return;
  }
  if(ui.drag){
    const it=state.items.find(i=>i.id===ui.drag.id);
    const dx=ui.mouse.x-ui.drag.last.x, dy=ui.mouse.y-ui.drag.last.y;
    if(dx||dy){ if(!ui.drag.moved) pushHistory(); moveItem(it,dx,dy); ui.drag.last=ui.mouse; ui.drag.moved=true; render(); }
    return;
  }
  if(ui.roomDraft){ ui.roomDraft.x1=ui.mouse.x; ui.roomDraft.y1=ui.mouse.y; render();
    document.getElementById('statLen').textContent=`${Math.abs(ui.roomDraft.x1-ui.roomDraft.x0).toFixed(2)} × ${Math.abs(ui.roomDraft.y1-ui.roomDraft.y0).toFixed(2)} m`;
    return; }
  if(ui.roomPoly && ui.roomPoly.length){ render();
    const last=ui.roomPoly[ui.roomPoly.length-1];
    if(last) document.getElementById('statLen').textContent=`lado: ${dist(last,ui.mouse).toFixed(2)} m · Enter/doble-click cierra`;
    return; }
  if(ui.openDraft){ ui.openDraft.x2=ui.mouse.x; ui.openDraft.y2=ui.mouse.y; render();
    document.getElementById('statLen').textContent=`ancho: ${Math.hypot(ui.openDraft.x2-ui.openDraft.x1, ui.openDraft.y2-ui.openDraft.y1).toFixed(2)} m`;
    return; }
  if(ui.draft){
    render();
    const last=ui.draft.points[ui.draft.points.length-1];
    if(last) document.getElementById('statLen').textContent=`segmento: ${dist(last,ui.mouse).toFixed(2)} m · total: ${(polyLen(ui.draft.points)+dist(last,ui.mouse)).toFixed(2)} m`;
    return;
  }
  render();
});

window.addEventListener('mouseup', e=>{
  if(ui.pan){ ui.pan=null; return; }
  if(ui.drag){ if(ui.drag.moved){ const di=state.items.find(i=>i.id===ui.drag.id);
      if(di&&di.kind==='opening') snapOpening(di);
      persist(); renderQuantities(); render(); renderProps(); } ui.drag=null; return; }
  if(ui.roomDraft){
    const r=ui.roomDraft; const x=Math.min(r.x0,r.x1), y=Math.min(r.y0,r.y1);
    const wd=Math.abs(r.x1-r.x0), ht=Math.abs(r.y1-r.y0);
    ui.roomDraft=null;
    if(wd>=0.25 && ht>=0.25){
      pushHistory();
      state.items.push({id:uid(), kind:'room', x, y, w:wd, h:ht, name:'Local '+(ui.nextRoom++)});
      persist(); renderQuantities();
    }
    document.getElementById('statLen').textContent='';
    render();
  }
  if(ui.openDraft){
    const o=ui.openDraft; ui.openDraft=null;
    const ot = o.sub==='door' ? 'puerta' : 'ventana'; const T=OPENING_TYPES[ot];
    const dragLen=Math.hypot(o.x2-o.x1,o.y2-o.y1);
    const width = dragLen>=0.3 ? dragLen : T.def;     // click corto => ancho típico
    const cx=(o.x1+o.x2)/2, cy=(o.y1+o.y2)/2;
    let dx=1,dy=0; if(dragLen>=0.3){ dx=(o.x2-o.x1)/dragLen; dy=(o.y2-o.y1)/dragLen; }
    const it={id:uid(), kind:'opening', otype:ot,
      x1:cx-dx*width/2, y1:cy-dy*width/2, x2:cx+dx*width/2, y2:cy+dy*width/2,
      thickness:wallThicknessAt({x:cx,y:cy}), alto:T.h, antepecho:T.sill};
    const onWall=snapOpening(it);     // pega al muro y la saca de la esquina
    if(onWall || dragLen>=0.3){
      if(T.family==='swing'||T.family==='double'){
        it.hingeEnd=(ui.doorHand==='der'?2:1);
        const base=defaultSwing(it);                  // base = abre hacia adentro
        it.swing=(ui.doorSwing==='afuera')? -base : base;
      }
      pushHistory(); state.items.push(it); ui.sel=it.id; persist(); renderQuantities(); renderProps();
    }
    document.getElementById('statLen').textContent='';
    render();
  }
});

svg.addEventListener('dblclick', e=>{ if(ui.draft) commitDraft(); else if(ui.roomPoly) commitRoomPoly(); });

svg.addEventListener('wheel', e=>{
  e.preventDefault();
  const w=toWorld(e); const f=e.deltaY<0?0.85:1.18;
  const nw=view.w*f, nh=view.h*f;
  view.minX = w.x - (w.x-view.minX)*(nw/view.w);
  view.minY = w.y - (w.y-view.minY)*(nh/view.h);
  view.w=nw; view.h=nh; setViewBox();
}, {passive:false});

function moveItem(it,dx,dy){
  if(it.kind==='room'){
    if(it.poly){ it.poly.forEach(p=>{ p.x=snap(p.x+dx); p.y=snap(p.y+dy); }); }
    else { it.x=snap(it.x+dx); it.y=snap(it.y+dy); }
  }
  else if(it.kind==='line'){ it.points.forEach(p=>{p.x=snap(p.x+dx); p.y=snap(p.y+dy);}); }
  else if(it.kind==='opening'){ it.x1=snap(it.x1+dx); it.y1=snap(it.y1+dy); it.x2=snap(it.x2+dx); it.y2=snap(it.y2+dy); }
  else if(it.kind==='symbol'){ it.x=snap(it.x+dx); it.y=snap(it.y+dy); }
}
function hitTest(w){
  // símbolos primero, luego líneas, luego ambientes
  for(let i=state.items.length-1;i>=0;i--){ const it=state.items[i];
    if(it.kind==='symbol' && !layerHidden(SYMBOLS[it.sym].layer)){
      const s=SYMBOLS[it.sym]; if(Math.abs(w.x-it.x)<s.w/2+0.1 && Math.abs(w.y-it.y)<s.h/2+0.1) return it;
    }
  }
  for(let i=state.items.length-1;i>=0;i--){ const it=state.items[i];
    if(it.kind==='opening' && !layerHidden('aberturas')){
      if(distToSeg(w,{x:it.x1,y:it.y1},{x:it.x2,y:it.y2}) < (it.thickness||0.12)/2+0.12) return it;
    }
  }
  for(let i=state.items.length-1;i>=0;i--){ const it=state.items[i];
    if(it.kind==='line' && !layerHidden(it.layer)){
      const tol = it.layer==='muros' ? Math.max(0.18,(it.thickness||0.12)/2+0.04) : 0.18;
      for(let j=1;j<it.points.length;j++) if(distToSeg(w,it.points[j-1],it.points[j])<tol) return it;
    }
  }
  for(let i=state.items.length-1;i>=0;i--){ const it=state.items[i];
    if(it.kind==='room' && !layerHidden('rooms')){
      if(roomContains(it,w)) return it;
    }
  }
  return null;
}

// ----------------------------------------------------------------------------
//  Teclado
// ----------------------------------------------------------------------------
window.addEventListener('keydown', e=>{
  if((e.ctrlKey||e.metaKey) && (e.key==='z'||e.key==='Z') && e.target.tagName!=='INPUT'){ e.preventDefault(); undo(); return; }
  if(e.target.tagName==='INPUT') return;
  if(e.key==='Enter'){ if(ui.draft) commitDraft(); else if(ui.roomPoly) commitRoomPoly(); }
  else if(e.key==='Escape'){ cancelDraft(); }
  else if(e.key==='Delete' || e.key==='Backspace'){ deleteSel(); }
  else if(e.key==='v'||e.key==='V') setTool('select');
  else if(e.key==='m'||e.key==='M') setTool('wall');
  else if(e.key==='a'||e.key==='A') setTool('room');
});
function deleteSel(){
  if(!ui.sel) return;
  pushHistory();
  state.items=state.items.filter(i=>i.id!==ui.sel); ui.sel=null;
  persist(); renderProps(); renderQuantities(); render();
}
document.getElementById('btnDel').onclick=deleteSel;
document.getElementById('btnFit').onclick=fitView;

function fitView(){
  const b=drawingBounds();
  if(!b){ view={minX:-1,minY:-1,w:18,h:12}; setViewBox(); render(); return; }
  const pad=1.2; const w=(b.maxX-b.minX)+pad*2, h=(b.maxY-b.minY)+pad*2;
  const rect=svg.getBoundingClientRect(); const ar=rect.width/rect.height;
  let vw=w, vh=h; if(vw/vh>ar) vh=vw/ar; else vw=vh*ar;
  view={minX:b.minX-pad-(vw-w)/2, minY:b.minY-pad-(vh-h)/2, w:vw, h:vh};
  setViewBox(); render();
}

// ----------------------------------------------------------------------------
//  Persistencia
// ----------------------------------------------------------------------------
function persist(){
  state.meta.title=document.getElementById('metaTitle').value;
  state.meta.loc=document.getElementById('metaLoc').value;
  localStorage.setItem(STORE_KEY, JSON.stringify({state, idc, nextRoom:ui.nextRoom, hidden:HIDDEN, dimMode:ui.dimMode}));
}

// ---- Deshacer ----
let history=[];
function pushHistory(){
  history.push(JSON.stringify({items:state.items, nextRoom:ui.nextRoom}));
  if(history.length>60) history.shift();
}
function undo(){
  if(!history.length) return;
  const d=JSON.parse(history.pop());
  state.items=d.items; ui.nextRoom=d.nextRoom; ui.sel=null;
  persist(); render(); renderQuantities(); renderProps();
}
document.getElementById('btnUndo').onclick=undo;
function restore(){
  try{
    const raw=localStorage.getItem(STORE_KEY); if(!raw) return false;
    const d=JSON.parse(raw); state=d.state; idc=d.idc||1; ui.nextRoom=d.nextRoom||1; HIDDEN=d.hidden||{};
    ui.dimMode=d.dimMode||'eje'; const dm=document.getElementById('dimMode'); if(dm) dm.value=ui.dimMode;
    document.getElementById('metaTitle').value=state.meta.title||'';
    document.getElementById('metaLoc').value=state.meta.loc||'';
    return true;
  }catch(_){ return false; }
}
document.getElementById('metaTitle').addEventListener('input',persist);
document.getElementById('metaLoc').addEventListener('input',persist);

document.getElementById('btnNew').onclick=()=>{
  if(!confirm('¿Crear un plano nuevo? Se perderá lo no guardado.')) return;
  state={items:[], meta:{title:'Plano sin título', loc:''}}; idc=1; ui.nextRoom=1; ui.sel=null; HIDDEN={};
  document.getElementById('metaTitle').value=state.meta.title; document.getElementById('metaLoc').value='';
  buildLayersPanel(); persist(); fitView(); renderProps(); renderQuantities();
};
document.getElementById('btnSave').onclick=()=>{
  persist();
  const blob=new Blob([JSON.stringify({state,idc,nextRoom:ui.nextRoom,hidden:HIDDEN},null,2)],{type:'application/json'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob);
  a.download=(state.meta.title||'plano').replace(/[^\w\-]+/g,'_')+'.json'; a.click();
};
document.getElementById('btnLoad').onclick=()=>document.getElementById('fileInput').click();
document.getElementById('fileInput').addEventListener('change',ev=>{
  const f=ev.target.files[0]; if(!f) return; const r=new FileReader();
  r.onload=()=>{ try{ const d=JSON.parse(r.result); state=d.state; idc=d.idc||1; ui.nextRoom=d.nextRoom||1; HIDDEN=d.hidden||{};
    document.getElementById('metaTitle').value=state.meta.title||''; document.getElementById('metaLoc').value=state.meta.loc||'';
    buildLayersPanel(); persist(); fitView(); renderProps(); renderQuantities();
  }catch(err){ alert('Archivo inválido'); } };
  r.readAsText(f); ev.target.value='';
});

// ----------------------------------------------------------------------------
//  Export PDF (vectorial, sin librerías, funciona offline)
// ----------------------------------------------------------------------------
function exportPDF(){
  const PW=841.89, PH=595.28, M=40;     // A4 apaisado en puntos
  const b=drawingBounds();
  let cs='';
  const f=n=>{ n=Math.round(n*1000)/1000; if(Object.is(n,-0)) n=0; return n.toString(); };
  const Yf=y=>PH-y;
  const setS=h=>{ const c=hex(h); cs+=`${f(c[0]/255)} ${f(c[1]/255)} ${f(c[2]/255)} RG\n`; };
  const setF=h=>{ const c=hex(h); cs+=`${f(c[0]/255)} ${f(c[1]/255)} ${f(c[2]/255)} rg\n`; };
  const lw=w=>{ cs+=`${f(Math.max(w,0.1))} w\n`; };
  const dash=a=>{ cs+= (a&&a.length)?`[${a.map(f).join(' ')}] 0 d\n`:`[] 0 d\n`; };
  const cap=n=>{ cs+=`${n} J\n`; }; const join=n=>{ cs+=`${n} j\n`; };
  const seg=(x1,y1,x2,y2)=>{ cs+=`${f(x1)} ${f(Yf(y1))} m ${f(x2)} ${f(Yf(y2))} l S\n`; };
  const polyline=pts=>{ pts.forEach((p,i)=> cs+=`${f(p[0])} ${f(Yf(p[1]))} ${i?'l':'m'}\n`); cs+='S\n'; };
  const polyFill=pts=>{ pts.forEach((p,i)=> cs+=`${f(p[0])} ${f(Yf(p[1]))} ${i?'l':'m'}\n`); cs+='h f\n'; };
  const rectFD=(x,y,w,h)=>{ cs+=`${f(x)} ${f(Yf(y+h))} ${f(w)} ${f(h)} re B\n`; };
  const rectS=(x,y,w,h)=>{ cs+=`${f(x)} ${f(Yf(y+h))} ${f(w)} ${f(h)} re S\n`; };
  const ell=(cx,cy,rx,ry,op)=>{ const k=0.5523, ox=rx*k, oy=ry*k;
    cs+=`${f(cx)} ${f(Yf(cy-ry))} m\n`;
    cs+=`${f(cx+ox)} ${f(Yf(cy-ry))} ${f(cx+rx)} ${f(Yf(cy-oy))} ${f(cx+rx)} ${f(Yf(cy))} c\n`;
    cs+=`${f(cx+rx)} ${f(Yf(cy+oy))} ${f(cx+ox)} ${f(Yf(cy+ry))} ${f(cx)} ${f(Yf(cy+ry))} c\n`;
    cs+=`${f(cx-ox)} ${f(Yf(cy+ry))} ${f(cx-rx)} ${f(Yf(cy+oy))} ${f(cx-rx)} ${f(Yf(cy))} c\n`;
    cs+=`${f(cx-rx)} ${f(Yf(cy-oy))} ${f(cx-ox)} ${f(Yf(cy-ry))} ${f(cx)} ${f(Yf(cy-ry))} c\n${op}\n`; };
  const escT=s=>String(s).replace(/[Ā-￿]/g,'?').replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');
  function txt(str,x,y,size,align,angDeg){
    const th=angDeg? -angDeg*Math.PI/180 : 0, co=Math.cos(th), si=Math.sin(th);
    const w=String(str).length*size*0.52, off= align==='center'? -w/2 : align==='right'? -w : 0;
    cs+='BT\n/F1 '+f(size)+' Tf\n';
    cs+=`${f(co)} ${f(si)} ${f(-si)} ${f(co)} ${f(x)} ${f(Yf(y))} Tm\n`;
    cs+=`${f(off)} ${f(-size*0.35)} Td (${escT(str)}) Tj\nET\n`;
  }

  // marco
  setS('#282828'); lw(0.8); rectS(M-10,M-10,PW-2*(M-10),PH-2*(M-10));
  setF('#1a1a1a'); txt(state.meta.title||'Plano', M, M+4, 16, 'left');
  const sub=[state.meta.loc, new Date().toLocaleDateString('es-AR')].filter(Boolean).join('  ·  ');
  if(sub){ setF('#5a5a5a'); txt(sub, M, M+20, 10, 'left'); }

  // área de dibujo (deja columna derecha para referencias)
  const areaX=M, areaY=M+34, colW=170, areaW=PW-2*M-colW, areaH=PH-areaY-M;
  let sc=1, ox=areaX, oy=areaY;
  if(b){ const gw=(b.maxX-b.minX)||1, gh=(b.maxY-b.minY)||1;
    sc=Math.min(areaW/gw, areaH/gh); ox=areaX+(areaW-gw*sc)/2; oy=areaY+(areaH-gh*sc)/2; }
  const X=x=> ox+(x-(b?b.minX:0))*sc, Y=y=> oy+(y-(b?b.minY:0))*sc;

  // ambientes (rectángulo o polígono; restan subambientes con relleno evenodd)
  const pdfNest=roomNesting();
  for(const it of state.items){ if(it.kind!=='room'||layerHidden('rooms')) continue;
    const holesArr=pdfNest.get(it.id)||[];
    const rings=[roomPts(it), ...holesArr.map(h=>roomPts(h))];
    setF('#e8e4c4'); setS('#aaa666'); lw(0.4); dash(null);
    for(const ring of rings){ ring.forEach((p,i)=> cs+=`${f(X(p.x))} ${f(Yf(Y(p.y)))} ${i?'l':'m'}\n`); cs+='h\n'; }
    cs+='B*\n';
    const c=roomLabelPoint(it, holesArr);
    setF('#323232'); txt(it.name, X(c.x), Y(c.y)-1, 9, 'center');
    txt(roomNetArea(it, holesArr).toFixed(2)+' m2', X(c.x), Y(c.y)+9, 7.5, 'center');
  }
  // muros: bordes oscuros gruesos + relleno gris claro; vértices macizos
  const muros=state.items.filter(it=>it.kind==='line'&&it.layer==='muros'&&!layerHidden('muros'));
  cap(2); join(0); dash(null); setS('#3a342c');
  for(const it of muros){ lw(Math.max((it.thickness||0.12)*sc,1.2)); polyline(it.points.map(p=>[X(p.x),Y(p.y)])); }
  cap(0); setS('#c7c1b5');
  for(const it of muros){ const T=it.thickness||0.12, edge=Math.min(Math.max(T*0.22,0.018),0.03);
    lw(Math.max((T-2*edge)*sc,0.4)); polyline(it.points.map(p=>[X(p.x),Y(p.y)])); }
  cap(1); join(1);
  // cañerías
  for(const it of state.items){ if(it.kind!=='line'||it.layer==='muros'||layerHidden(it.layer)) continue;
    const L=LAYERS[it.layer]; setS(L.color); lw(1.3); dash(L.dash?L.dash.map(v=>v*0.9):null);
    polyline(it.points.map(p=>[X(p.x),Y(p.y)]));
  }
  dash(null);
  // aberturas
  for(const it of state.items){ if(it.kind!=='opening'||layerHidden('aberturas')) continue;
    const {gap,strokes}=openingPrimitives(it);
    setF('#ffffff'); polyFill(gap.map(p=>[X(p[0]),Y(p[1])]));
    for(const st of strokes){ setS(st.color); lw(st.w*0.85); dash(st.dash?st.dash.map(v=>v*0.9):null);
      polyline(st.pts.map(p=>[X(p[0]),Y(p[1])])); }
    dash(null);
  }
  // símbolos (formas reales, igual que en pantalla)
  for(const it of state.items){ if(it.kind!=='symbol'||layerHidden(SYMBOLS[it.sym].layer)) continue;
    const s=SYMBOLS[it.sym], w=s.w, h=s.h, x=it.x, y=it.y;
    setS(LAYERS[s.layer].color); setF('#ffffff'); lw(0.9);
    if(it.sym==='inodoro'){
      rectFD(X(x-w/2), Y(y+h/2-0.18), w*sc, 0.18*sc);
      ell(X(x), Y(y-0.05), (w/2)*sc, ((h-0.18)/2)*sc, 'B');
    } else if(it.sym==='lavabo'||it.sym==='pileta'){
      rectFD(X(x-w/2), Y(y-h/2), w*sc, h*sc);
      ell(X(x), Y(y), (w*0.32)*sc, (h*0.3)*sc, 'S');
    } else if(it.sym==='luzboca'){
      ell(X(x), Y(y), (w/2)*sc, (w/2)*sc, 'B');
      seg(X(x-w/2),Y(y),X(x+w/2),Y(y)); seg(X(x),Y(y-w/2),X(x),Y(y+w/2));
    } else if(it.sym==='llave'){
      ell(X(x), Y(y), (w/2)*sc, (w/2)*sc, 'B'); seg(X(x),Y(y),X(x+w*0.45),Y(y-w*0.45));
    } else if(it.sym==='gasart'){
      rectFD(X(x-w/2), Y(y-h/2), w*sc, h*sc);
      ell(X(x-w*0.18), Y(y-h*0.15), 0.07*sc, 0.07*sc, 'S');
      ell(X(x+w*0.18), Y(y-h*0.15), 0.07*sc, 0.07*sc, 'S');
    } else {
      rectFD(X(x-w/2), Y(y-h/2), w*sc, h*sc);
    }
  }
  // rótulo de ancho de muro (cm) repetido, por encima de las aberturas
  if(!layerHidden('muros') && !layerHidden('cotas')){ setF('#3a342c');
    for(const lb of wallWidthLabels()) txt(lb.str, X(lb.x), Y(lb.y), 4.5, 'center', lb.ang);
  }
  // cotas encadenadas
  if(!layerHidden('cotas')){
    const dims=computeDimensions();
    setS('#138a5e'); setF('#0e6b48'); lw(0.5); dash(null);
    for(const L of dims.lines) seg(X(L[0]),Y(L[1]),X(L[2]),Y(L[3]));
    for(const t of dims.texts) txt(t.str, X(t.x), Y(t.y), t.big?7.5:6.3, 'center', t.ang);
  }

  // columna de referencias
  const rx=PW-M-colW+12, rw=colW-12, ry=areaY;
  setS('#282828'); setF('#ffffff'); lw(0.5); rectS(rx, ry, rw, areaH);
  setF('#1a1a1a'); txt('REFERENCIAS', rx+8, ry+16, 10, 'left');
  let yy=ry+34;
  const ref=[['muros','Muros'],['agua','Agua'],['gas','Gas'],['luz','Electricidad'],['cloaca','Cloaca']];
  for(const [k,label] of ref){
    setS(LAYERS[k].color); lw(k==='muros'?2.4:1.4); dash(LAYERS[k].dash?LAYERS[k].dash.map(v=>v*0.9):null);
    seg(rx+8, yy-2, rx+30, yy-2); dash(null);
    setF('#1a1a1a'); txt(label, rx+38, yy, 8.5, 'left'); yy+=16;
  }
  const q=compute();
  yy+=8; setF('#1a1a1a'); txt('COMPUTO', rx+8, yy, 10, 'left'); yy+=16;
  const rows=[['Superficie total', q.totalArea.toFixed(2)+' m2'],['Muros', q.wall.toFixed(2)+' m'],
    ['Agua', q.pipe.agua.toFixed(2)+' m'],['Gas', q.pipe.gas.toFixed(2)+' m'],
    ['Electricidad', q.pipe.luz.toFixed(2)+' m'],['Cloaca', q.pipe.cloaca.toFixed(2)+' m'],
    ['Puertas', String(q.doors)],['Ventanas', String(q.windows)]];
  if(q.vanos) rows.push(['Vanos/arcadas', String(q.vanos)]);
  for(const [a,bv] of rows){ setF('#333'); txt(a, rx+8, yy, 8, 'left'); txt(bv, rx+rw-8, yy, 8, 'right'); yy+=13.5; }
  // nota de escala
  setF('#777'); txt((sc?`Escala aprox 1:${Math.round((1/0.352778)*1000/sc)} (A4)`:'')+'  ·  Editor de Planos', M, PH-M+18, 8, 'left');

  // ensamblado del PDF
  const objs=[];
  objs[1]='<< /Type /Catalog /Pages 2 0 R >>';
  objs[2]='<< /Type /Pages /Kids [3 0 R] /Count 1 >>';
  objs[3]=`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(PW)} ${f(PH)}] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>`;
  objs[4]=`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`;
  objs[5]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  let pdf='%PDF-1.4\n'; const off=[];
  for(let i=1;i<=5;i++){ off[i]=pdf.length; pdf+=`${i} 0 obj\n${objs[i]}\nendobj\n`; }
  const xref=pdf.length;
  pdf+='xref\n0 6\n0000000000 65535 f \n';
  for(let i=1;i<=5;i++) pdf+=String(off[i]).padStart(10,'0')+' 00000 n \n';
  pdf+=`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;

  const bytes=new Uint8Array(pdf.length);
  for(let i=0;i<pdf.length;i++) bytes[i]=pdf.charCodeAt(i)&0xff;
  const blob=new Blob([bytes],{type:'application/pdf'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob);
  a.download=(state.meta.title||'plano').replace(/[^\w\-]+/g,'_')+'.pdf'; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href), 4000);
}
function hex(h){ h=h.replace('#',''); return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16)]; }
document.getElementById('btnPdf').onclick=exportPDF;

// ----------------------------------------------------------------------------
//  Init
// ----------------------------------------------------------------------------
document.getElementById('wallW').addEventListener('change', e=>{
  ui.wallWidth=parseFloat(e.target.value);
  if(ui.tool!=='wall') setTool('wall');
});
document.getElementById('doorHand').addEventListener('change', e=>{ ui.doorHand=e.target.value; });
document.getElementById('doorSwingSel').addEventListener('change', e=>{ ui.doorSwing=e.target.value; });
document.getElementById('dimMode').addEventListener('change', e=>{ ui.dimMode=e.target.value; persist(); fitView(); });
const snapSel=document.getElementById('snapSel');
if(snapSel){ snapSel.value=String(SNAP); snapSel.addEventListener('change', e=>{
  SNAP=parseFloat(e.target.value);
  const st=document.getElementById('statSnap'); if(st) st.textContent='SNAP '+Math.round(SNAP*100)+' cm';
}); }
buildToolbars();
const had=restore();
buildLayersPanel();
setTool('select');
if(had) fitView(); else { setViewBox(); render(); }
renderQuantities(); renderProps();
window.addEventListener('resize', ()=>render());
