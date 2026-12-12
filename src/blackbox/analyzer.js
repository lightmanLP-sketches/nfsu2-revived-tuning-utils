// Analyzer page script, loaded by analyzer.html. Its script was split out of
// the top-level analyzer.html because an extension page (MV3) may not run inline
// scripts. This copy is maintained here; the last block is the BLACKBOX embed
// hook.
'use strict';
const PALETTE = ['#6f8cf0','#f0a04b','#4cc38a','#e5668a','#b48cf0','#d8d45a','#4fc3d9','#e5604d','#a3d65c','#d98ad6','#c9a27a','#9aa5b8'];
const COLORS = [...PALETTE];
const byId = (id) => document.getElementById(id);

let all = [];
let cmp = [];
let refId = null;
let tab = 'compare';
let sortKey = 'time';
let sortDir = 1;
let runs = [];
let ref = 0;
let zoom = null;
let cursor = null;
let extra = '';
let finish = 0;
let focus = null;

const REQUIRED_COLUMNS = ['time','speed','pos.0','pos.1'];

function parse(text,name){
  const lines=text.split(/\r?\n/).filter(l=>l);
  const head=lines[0].split(',');
  const miss=REQUIRED_COLUMNS.filter(c=>!head.includes(c));
  if(miss.length) throw new Error(name+' is not a Blackbox CSV (missing '+miss.join(', ')+')');
  const c={};head.forEach(h=>c[h]=[]);
  for(let i=1;i<lines.length;i++){
    const v=lines[i].split(',');if(v.length!==head.length)continue;
    for(let j=0;j<head.length;j++){const s=v[j];c[head[j]].push(s==='true'?1:s==='false'?0:s!==''&&!isNaN(s)?+s:s)}
  }
  if(!c.time.length) throw new Error(name+' has no data rows');
  return {name,c};
}

function prepare(r){
  const c=r.c;let s0=c.speed.findIndex(v=>v>0.5);if(s0<0)s0=0;
  for(const k in c)c[k]=c[k].slice(s0);
  const n=r.n=c.time.length;
  r.t=c.time.map(v=>v-c.time[0]);
  r.kmh=c.speed.map(v=>v*3.6);
  r.d=new Array(n).fill(0);
  for(let i=1;i<n;i++){const s=Math.hypot(c['pos.0'][i]-c['pos.0'][i-1],c['pos.1'][i]-c['pos.1'][i-1]);r.d[i]=r.d[i-1]+(s<25?s:0)}
  const avg=(a,b)=>c[a]?c[a].map((v,i)=>(Math.abs(v)+Math.abs(c[b][i]))/2):null;
  r.slipF=avg('wheels.slipLat.0','wheels.slipLat.1');
  r.slipR=avg('wheels.slipLat.2','wheels.slipLat.3');
}

/* place every run on the reference run's distance, so the same metre is the same spot */
function align(){
  const A=runs[ref],ax=A.c['pos.0'],ay=A.c['pos.1'];
  for(const r of runs){
    if(r===A){r.x=A.d;r.off=0;continue}
    const bx=r.c['pos.0'],by=r.c['pos.1'];let j=0,best=0;const off=[];r.x=[];
    for(let i=0;i<r.n;i++){
      let lo=Math.max(j-50,0),hi=Math.min(j+250,A.n),m=1e18;
      for(let k=lo;k<hi;k++){const q=(ax[k]-bx[i])**2+(ay[k]-by[i])**2;if(q<m){m=q;j=k}}
      if(m>900){for(let k=0;k<A.n;k+=3){const q=(ax[k]-bx[i])**2+(ay[k]-by[i])**2;if(q<m){m=q;j=k}}}
      off.push(Math.sqrt(m));best=Math.max(best,A.d[j]);r.x.push(best);
    }
    off.sort((a,b)=>a-b);r.off=off[off.length>>1];
  }
}

/* value of array v of run r at reference distance x */
function valueAt(run, values, x) {
  const positions = run.x;
  let low = 0;
  let high = positions.length - 1;
  if (x < positions[0] - 1 || x > positions[high] + 1) return null;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (positions[middle] < x) low = middle + 1;
    else high = middle;
  }
  if (!low) return values[0];
  const fraction =
    positions[low] === positions[low - 1]
      ? 0
      : (x - positions[low - 1]) / (positions[low] - positions[low - 1]);
  return typeof values[low] === 'number'
    ? values[low - 1] + (values[low] - values[low - 1]) * Math.max(0, Math.min(1, fraction))
    : values[low];
}
const average = (values) =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
const median = (values) => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[sorted.length >> 1];
};
const maxValue = (values) => values.reduce((max, value) => (value > max ? value : max), -Infinity);
const formatTime = (seconds) =>
  seconds == null
    ? '–'
    : seconds >= 60
      ? Math.floor(seconds / 60) + ':' + (seconds % 60).toFixed(2).padStart(5, '0')
      : seconds.toFixed(2) + ' s';
const timeShare = (run, predicate) => {
  let matched = 0;
  let total = 0;
  for (let i = 1; i < run.n; i++) {
    const dt = Math.max(0, run.t[i] - run.t[i - 1]);
    total += dt;
    if (predicate(i)) matched += dt;
  }
  return total ? (100 * matched) / total : 0;
};

function eventsOf(r){return r.ev||(r.ev=findEvents(r))}
function findEvents(r){
  const c=r.c,out=[];
  const inc=(k,label,extraTxt)=>{if(!c[k])return;for(let i=1;i<r.n;i++)if(c[k][i]>c[k][i-1])out.push({i,label,info:extraTxt?extraTxt(i):''})};
  inc('events.impacts','Impact',i=>(c['events.impactWith']?c['events.impactWith'][i]+', ':'')+'force '+(+c['events.impactDv']?.[i]||0).toFixed(1));
  inc('events.resets','Reset');inc('events.landings','Landing');inc('events.repairs','Repair');inc('events.nitrousStarts','Nitrous');
  return out.sort((a,b)=>a.i-b.i);
}
const hard=(r,e)=>e.label==='Impact'&&r.c['events.impactDv']&&r.c['events.impactDv'][e.i]>5;

function summary(){
  const end=finish;
  const rows=[
    ['Car',r=>r.c.carModel?r.c.carModel[0]:'–'],
    ['Time to finish ('+(end/1000).toFixed(2)+' km)',r=>valueAt(r,r.t,end),formatTime,-1],
    ['Recording length',r=>r.t[r.n-1],formatTime],
    ['Distance driven (km)',r=>r.d[r.n-1]/1000,v=>v.toFixed(2)],
    ['Top speed (km/h)',r=>maxValue(r.kmh),v=>v.toFixed(0),1],
    ['Average speed (km/h)',r=>r.d[r.n-1]/r.t[r.n-1]*3.6,v=>v.toFixed(0),1],
    ['Full throttle (% time)',r=>r.c.throttle&&timeShare(r,i=>r.c.throttle[i]>.98)],
    ['Braking (% time)',r=>r.c.brake&&timeShare(r,i=>r.c.brake[i]>.5)],
    ['Coasting (% time)',r=>r.c.throttle&&timeShare(r,i=>r.c.throttle[i]<.05&&r.c.brake[i]<.05)],
    ['Full steering (% time)',r=>r.c.steer&&timeShare(r,i=>Math.abs(r.c.steer[i])>.95)],
    ['Handbrake (% time)',r=>r.c.handbrake&&timeShare(r,i=>r.c.handbrake[i]>.5)],
    ['Max rpm',r=>r.c.rpm&&maxValue(r.c.rpm),v=>v.toFixed(0)],
    ['Gear changes up / down',r=>r.c['events.shiftsUp']&&[r.c['events.shiftsUp'],r.c['events.shiftsDown']].map(a=>a[r.n-1]-a[0]).join(' / '),v=>v],
    ['Time in each gear (%)',r=>r.c.gear&&[...new Set(r.c.gear)].sort((a,b)=>a-b).map(g=>(g<0?'R':g===0?'N':g)+': '+timeShare(r,i=>r.c.gear[i]===g).toFixed(0)).join('  '),v=>v],
    ['Hard hits',r=>eventsOf(r).filter(e=>hard(r,e)).length,v=>v,-1],
    ['All impacts',r=>eventsOf(r).filter(e=>e.label==='Impact').length,v=>v,-1],
    ['Any wheel on rough road (% time)',r=>r.c['wheels.surface.0']&&timeShare(r,i=>[0,1,2,3].some(w=>String(r.c['wheels.surface.'+w][i]).startsWith('ROUGH')))],
    ['In the air (s)',r=>r.c.airborne&&timeShare(r,i=>r.c.airborne[i])/100*r.t[r.n-1],v=>v.toFixed(2)],
    ['Peak turning force, 95th percentile (g)',r=>{if(!r.c['angVel.2'])return null;const a=r.c.speed.map((v,i)=>Math.abs(v*r.c['angVel.2'][i])/9.81).sort((x,y)=>x-y);return a[Math.floor(a.length*.95)]},v=>v.toFixed(2)],
    ['Front ÷ rear side slip when turning',r=>{if(!r.slipF)return null;const k=[...r.kmh.keys()].filter(i=>r.kmh[i]>60&&Math.abs(r.c.steer[i])>.5);return k.length?median(k.map(i=>r.slipF[i]))/(median(k.map(i=>r.slipR[i]))||1):null},v=>v.toFixed(1)+'×'],
  ];
  let h='<tr><th></th>'+runs.map((r,i)=>'<th><span class="sw" style="background:'+COLORS[i%COLORS.length]+'"></span>'+escapeHtml(r.name)+'</th>').join('')+'</tr>';
  for(const [label,get,fmt,dir] of rows){
    const v=runs.map(get);
    const nums=v.filter(x=>typeof x==='number');
    const best=dir&&nums.length>1&&new Set(nums).size>1?(dir>0?Math.max(...nums):Math.min(...nums)):null;
    h+='<tr><td>'+label+'</td>'+v.map(x=>'<td'+(x===best?' class="best"':'')+'>'+(x==null||x===false?'–':escapeHtml((fmt||(n=>typeof n==='number'?n.toFixed(1):n))(x)))+'</td>').join('')+'</tr>';
  }
  byId('summary').innerHTML=h;
}
function escapeHtml(text) {
  return String(text).replace(/[&<>"]/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
  })[character]);
}

const CHARTS=[
  ['Speed (km/h)',r=>r.kmh,190],
  ['Time gap to reference (s, below 0 is ahead)',null,120],
  ['Throttle',r=>r.c.throttle,80],['Brake',r=>r.c.brake,80],['Steering',r=>r.c.steer,100],
  ['RPM',r=>r.c.rpm,110],['Gear',r=>r.c.gear,90],
  ['Front tyre side slip',r=>r.slipF,110],['Rear tyre side slip',r=>r.slipR,110],
  ['Slide angle',r=>r.c.slipAngle,100],
];
let drawn=[];
function range(){return zoom||[0,finish]}
function fitCanvas(canvas, height) {
  const density = devicePixelRatio || 1;
  const width = canvas.clientWidth;
  canvas.width = width * density;
  canvas.height = height * density;
  canvas.style.height = height + 'px';
  const context = canvas.getContext('2d');
  context.scale(density, density);
  return [context, width];
}

function buildCharts(){
  const box=byId('charts');box.innerHTML='';drawn=[];
  const list=CHARTS.slice();
  if(extra)list.push([extra,r=>r.c[extra],150]);
  for(const [title,get,h] of list){
    if(get?!runs.some(r=>get(r)&&typeof get(r)[0]==='number'):runs.length<2)continue;
    const el=document.createElement('div');el.className='card ch';el.innerHTML='<b>'+escapeHtml(title)+'</b><canvas></canvas>';
    box.appendChild(el);const cv=el.querySelector('canvas');
    const item={cv,get,h,title};drawn.push(item);hook(cv);
  }
  drawCharts();
}
function series(item,r,x){
  if(item.get){const v=item.get(r);return v?valueAt(r,v,x):null}
  const A=runs[ref],a=valueAt(r,r.t,x),b=valueAt(A,A.t,x);return a==null||b==null?null:a-b;
}
function drawCharts(){
  const [x0,x1]=range();
  for(const it of drawn){
    const L=44,key=x0+':'+x1+':'+it.cv.clientWidth+':'+ref+':'+finish;
    const overlay=(g,W)=>{const mark=(x,c)=>{if(x<x0||x>x1)return;const px=L+W*(x-x0)/(x1-x0);g.strokeStyle=c;g.lineWidth=1;g.beginPath();g.moveTo(px,0);g.lineTo(px,it.h-14);g.stroke()};
      if(cursor!=null)mark(cursor,'#e8eaee');if(it.drag){mark(it.drag[0],'#6f8cf0');mark(it.drag[1],'#6f8cf0')}};
    if(it.key===key){const g=it.cv.getContext('2d');g.save();g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,it.cv.width,it.cv.height);g.drawImage(it.base,0,0);g.restore();overlay(g,it.cv.clientWidth-L-4);continue}
    const [g,w]=fitCanvas(it.cv,it.h),W=w-L-4,N=Math.max(2,Math.floor(W));
    const data=runs.map(r=>Array.from({length:N},(_,i)=>series(it,r,x0+(x1-x0)*i/(N-1))));
    let lo=Infinity,hi=-Infinity;for(const s of data)for(const v of s)if(v!=null){lo=Math.min(lo,v);hi=Math.max(hi,v)}
    if(lo>hi){lo=0;hi=1}if(hi-lo<1e-6){hi=lo+1}
    const Y=v=>it.h-16-(v-lo)/(hi-lo)*(it.h-22);
    g.font='11px system-ui';g.fillStyle='#949aa4';g.strokeStyle='#34373d';g.lineWidth=1;
    for(const v of [lo,(lo+hi)/2,hi]){g.beginPath();g.moveTo(L,Y(v));g.lineTo(w,Y(v));g.stroke();g.fillText(Math.abs(hi-lo)>20?v.toFixed(0):v.toFixed(2),2,Y(v)+4)}
    for(let i=0;i<=5;i++){const x=x0+(x1-x0)*i/5;g.textAlign=i===5?'right':i?'center':'left';g.fillText((x/1000).toFixed(2)+' km',L+W*i/5,it.h-2)}
    g.textAlign='left';
    data.forEach((s,k)=>{g.strokeStyle=COLORS[k%COLORS.length];g.lineWidth=1.3;g.beginPath();let pen=false;s.forEach((v,i)=>{if(v==null){pen=false;return}const x=L+W*i/(N-1);pen?g.lineTo(x,Y(v)):g.moveTo(x,Y(v));pen=true});g.stroke()});
    it.base=document.createElement('canvas');it.base.width=it.cv.width;it.base.height=it.cv.height;it.base.getContext('2d').drawImage(it.cv,0,0);it.key=key;
    overlay(g,W);
  }
}
function hook(cv){
  const it=()=>drawn.find(d=>d.cv===cv);
  const toX=e=>{const b=cv.getBoundingClientRect(),[x0,x1]=range();return x0+(x1-x0)*Math.max(0,Math.min(1,(e.clientX-b.left-44)/(b.width-48)))};
  let start=null;
  cv.onpointerdown=e=>{start=toX(e);cv.setPointerCapture(e.pointerId)};
  cv.onpointermove=e=>{cursor=toX(e);if(start!=null)it().drag=[start,cursor];update()};
  cv.onpointerup=e=>{const end=toX(e);if(start!=null&&Math.abs(end-start)>15)zoom=[Math.min(start,end),Math.max(start,end)];start=null;it().drag=null;update()};
  cv.onpointercancel=()=>{start=null;it().drag=null};
}
let pending=false;
function update(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;drawCharts();drawMap();readout()})}
function readout(){
  if(cursor==null){byId('readout').textContent='Point at a chart to read values.';return}
  byId('readout').innerHTML='<b>'+(cursor/1000).toFixed(3)+' km</b> '+runs.map((r,i)=>{
    const v=valueAt(r,r.kmh,cursor);if(v==null)return'';
    const f=(a,d)=>a?(+valueAt(r,a,cursor)).toFixed(d):'–';
    if(runs.length>4)return '<span style="margin-left:14px;color:'+COLORS[i%COLORS.length]+'">'+escapeHtml(r.name)+': '+v.toFixed(0)+' km/h, '+formatTime(valueAt(r,r.t,cursor))+'</span>';
    return '<span style="margin-left:14px;color:'+COLORS[i%COLORS.length]+'">'+escapeHtml(r.name)+': '+v.toFixed(0)+' km/h, gear '+f(r.c.gear&&r.c.gear,0)+', throttle '+f(r.c.throttle,1)+', brake '+f(r.c.brake,1)+', steer '+f(r.c.steer,1)+', '+formatTime(valueAt(r,r.t,cursor))+'</span>'}).join('');
}

const MODES={speed:'Speed',diff:'Which run is faster',pedal:'Throttle and brake',gear:'Gear',slip:'Front tyre slip'};
let mapPts=null;
function drawMap(){
  const cv=byId('map'),[g,w]=fitCanvas(cv,420),A=runs[ref],X=A.c['pos.0'],Y=A.c['pos.1'];
  let a=Infinity,b=-Infinity,c=Infinity,d=-Infinity;for(let i=0;i<A.n;i++){a=Math.min(a,X[i]);b=Math.max(b,X[i]);c=Math.min(c,Y[i]);d=Math.max(d,Y[i])}
  const k=Math.min((w-30)/(b-a||1),390/(d-c||1)),ox=(w-(b-a)*k)/2,oy=(420-(d-c)*k)/2;
  const P=i=>[ox+(X[i]-a)*k,420-oy-(Y[i]-c)*k];
  let mode=byId('mapmode').value;const other=runs.findIndex((r,i)=>i!==ref);
  const hue=t=>'hsl('+(230-230*Math.max(0,Math.min(1,t)))+',75%,60%)';
  const top=maxValue(A.kmh),sm=A.slipF?maxValue(A.slipF):1;
  g.lineWidth=5;g.lineCap='round';
  for(let i=3;i<A.n;i+=3){
    let col='#888';
    if(mode==='speed')col=hue(A.kmh[i]/top);
    else if(mode==='diff'&&other>=0){const v=valueAt(runs[other],runs[other].kmh,A.d[i]);if(v!=null){const q=Math.max(-1,Math.min(1,(v-A.kmh[i])/30));col=Math.abs(q)<.1?'#777':q>0?COLORS[other%COLORS.length]:COLORS[ref%COLORS.length]}}
    else if(mode==='pedal')col=A.c.brake&&A.c.brake[i]>.5?'#e5484d':A.c.throttle&&A.c.throttle[i]>.98?'#4cc38a':'#d8d45a';
    else if(mode==='gear'&&A.c.gear)col=COLORS[Math.max(0,A.c.gear[i])%COLORS.length];
    else if(mode==='slip'&&A.slipF)col=hue(A.slipF[i]/sm*1.5);
    g.strokeStyle=col;g.beginPath();g.moveTo(...P(i-3));g.lineTo(...P(i));g.stroke();
  }
  g.fillStyle='#e8eaee';g.font='11px system-ui';
  for(let km=0;km*1000<A.d[A.n-1];km++){const i=A.d.findIndex(v=>v>=km*1000),p=P(i);g.fillText(km?km+' km':'Start',p[0]+6,p[1]-6)}
  runs.forEach((r,n)=>eventsOf(r).filter(e=>hard(r,e)).forEach(e=>{const i=Math.max(0,A.d.findIndex(v=>v>=r.x[e.i])),p=P(i);g.strokeStyle=COLORS[n%COLORS.length];g.lineWidth=2;const s=4+n*2;g.beginPath();g.moveTo(p[0]-s,p[1]-s);g.lineTo(p[0]+s,p[1]+s);g.moveTo(p[0]+s,p[1]-s);g.lineTo(p[0]-s,p[1]+s);g.stroke()}));
  if(cursor!=null){let i=A.d.findIndex(v=>v>=cursor);if(i<0)i=A.n-1;const p=P(i);g.beginPath();g.arc(p[0],p[1],7,0,7);g.strokeStyle='#fff';g.lineWidth=2;g.stroke()}
  mapPts={P,A};
  byId('mapkey').textContent={speed:'Blue is slow, red is fast (reference run).',diff:other<0?'Load a second run to compare.':'Coloured by the run that is faster there (Run '+(other+1)+' against Run '+(ref+1)+'). Grey is within 3 km/h.',pedal:'Green full throttle, red braking, yellow partial or coasting.',gear:'One colour per gear.',slip:'Warmer means the front tyres slide more.'}[mode]+' Crosses mark hard hits.';
}
byId('map').onpointermove=e=>{if(!mapPts)return;const b=e.target.getBoundingClientRect(),mx=e.clientX-b.left,my=e.clientY-b.top;let best=1e9,bi=-1;for(let i=0;i<mapPts.A.n;i+=2){const p=mapPts.P(i),q=(p[0]-mx)**2+(p[1]-my)**2;if(q<best){best=q;bi=i}}if(best<900){cursor=mapPts.A.d[bi];update()}};

function corners(){
  const A=runs[ref],w=A.c['angVel.2'],out=[];if(!w)return out;
  let start=null,sign=0;
  for(let i=0;i<=A.n;i++){
    let s=0;if(i<A.n){let t=0,n=0;for(let k=Math.max(0,i-8);k<Math.min(A.n,i+8);k++){t+=w[k];n++}t/=n;s=Math.abs(t)>.3&&A.kmh[i]>30?Math.sign(t):0}
    if(s!==sign){if(sign&&A.d[i-1]-A.d[start]>35)out.push([A.d[start],A.d[i-1],sign]);start=i;sign=s}
  }
  const m=[];
  for(const [a,b,dir] of out){const p=m[m.length-1];if(p&&a-p.b<90&&b-p.a<450){p.b=b;if(p.dir!==(dir>0?'left':'right'))p.dir='S-bend'}else m.push({a,b,dir:dir>0?'left':'right'})}
  const res=[];for(const c of m){if(c.a>=finish)break;const prev=res.length?res[res.length-1].b:0;res.push({a:Math.max(prev,c.a-90),b:Math.min(finish,c.b+40),dir:c.dir,n:res.length})}
  return res.filter(c=>c.b-c.a>30);
}
function segment(r,a,b){
  const t0=valueAt(r,r.t,a),t1=valueAt(r,r.t,b);if(t0==null||t1==null)return null;
  let min=Infinity;for(let x=a;x<=b;x+=3)min=Math.min(min,valueAt(r,r.kmh,x));
  return {time:t1-t0,in:valueAt(r,r.kmh,a),min,out:valueAt(r,r.kmh,b)};
}
function segTable(el,head,list,first){
  let h='<tr><th>'+head+'</th>'+runs.map((r,i)=>'<th style="color:'+COLORS[i%COLORS.length]+'">'+escapeHtml(r.name)+' time</th><th style="color:'+COLORS[i%COLORS.length]+'">speeds</th>').join('')+'</tr>';
  list.forEach((s,n)=>{
    const v=runs.map(r=>segment(r,s[0],s[1]));const ts=v.filter(Boolean).map(x=>x.time),best=ts.length>1?Math.min(...ts):null;
    h+='<tr data-a="'+s[0]+'" data-b="'+s[1]+'"><td>'+first(s,n)+'</td>'+v.map(x=>x?'<td'+(x.time===best?' class="best"':'')+'>'+x.time.toFixed(2)+'</td><td>'+x.in.toFixed(0)+' / '+x.min.toFixed(0)+' / '+x.out.toFixed(0)+'</td>':'<td>–</td><td>–</td>').join('')+'</tr>';
  });
  el.innerHTML=h;
}
function tables(){
  const spread=c=>{const t=runs.map(r=>segment(r,c.a,c.b)).filter(Boolean).map(x=>x.time);return Math.max(...t)-Math.min(...t)};
  const list=corners();if(byId('cornersort').value==='loss'&&runs.length>1)list.sort((x,y)=>spread(y)-spread(x));
  segTable(byId('corners'),'Corner',list.map(c=>[c.a,c.b,c]),s=>cornerName(s[2]));
  const secs=[];for(let a=0;a<finish;a+=500)secs.push([a,Math.min(a+500,finish)]);
  segTable(byId('sections'),'Section',secs,s=>(s[0]/1000).toFixed(1)+' to '+(s[1]/1000).toFixed(1)+' km');
  let h='<tr><th>Run</th><th>Time</th><th>Where (km)</th><th>Event</th><th>Speed (km/h)</th><th>Detail</th></tr>';
  runs.forEach((r,n)=>eventsOf(r).forEach(e=>{h+='<tr data-a="'+Math.max(0,r.x[e.i]-150)+'" data-b="'+(r.x[e.i]+150)+'"><td style="color:'+COLORS[n%COLORS.length]+'">'+escapeHtml(r.name)+'</td><td>'+formatTime(r.t[e.i])+'</td><td>'+(r.x[e.i]/1000).toFixed(2)+'</td><td>'+(hard(r,e)?'<b>Hard hit</b>':e.label)+'</td><td>'+r.kmh[e.i].toFixed(0)+'</td><td>'+escapeHtml(e.info)+'</td></tr>'}));
  byId('events').innerHTML=h;
}
for(const id of ['corners','sections','events'])byId(id).onclick=e=>{const tr=e.target.closest('tr[data-a]');if(!tr)return;zoom=[+tr.dataset.a,+tr.dataset.b];cursor=null;drawCharts();drawMap();byId('charts').scrollIntoView()};

/* ref, cmp and runs are rebuilt from all after every change */
function render(){
  byId('app').hidden=!all.length;byId('msg').textContent='';stop();
  if(!all.length)return;
  all.forEach((r,i)=>r.color=PALETTE[i%PALETTE.length]);
  if(!all.some(r=>r.id===refId)){try{refId=localStorage.getItem('bbx-ref')}catch(e){}}
  if(!all.some(r=>r.id===refId)){const len=r=>r.n>1?r.kmh.length&&Math.round(r.c['pos.0'].length):0;refId=[...all].sort((a,b)=>len(b)-len(a))[0].id}
  runs=all;ref=all.findIndex(r=>r.id===refId);all.forEach(r=>r.sk=null);align();
  cmp=all.filter(r=>r.off<=30);
  let f=0;try{f=+localStorage.getItem('bbx-finish-'+refId)}catch(e){}
  finish=Math.min(f||autoFinish(),all[ref].d[all[ref].n-1]);byId('finish').value=(finish/1000).toFixed(3);
  if(cmp.every(r=>r.show==null)){const fastest=[...cmp].sort((a,b)=>(timeOf(a)??1e9)-(timeOf(b)??1e9));const pick=new Set([all[ref],...fastest.slice(0,3),cmp[cmp.length-1]]);cmp.forEach(r=>r.show=cmp.length<=4||pick.has(r))}
  cmp.forEach(r=>{if(r.show==null)r.show=true});
  choose();zoom=null;cursor=null;clock=0;refresh();
}
function choose(){
  runs=cmp.filter(r=>r.show||r.id===refId);ref=runs.findIndex(r=>r.id===refId);
  const keys=Object.keys(runs[ref].c).filter(k=>typeof runs[ref].c[k][0]==='number').sort();
  byId('extra').innerHTML='<option value="">Add any other channel…</option>'+keys.map(k=>'<option'+(k===extra?' selected':'')+'>'+escapeHtml(k)+'</option>').join('');
  byId('chips').innerHTML='<span class="dim">Charted:</span>'+cmp.map(r=>'<label class="card"><input type="checkbox" data-show="'+r.id+'"'+(r.show||r.id===refId?' checked':'')+(r.id===refId?' disabled':'')+'> <span class="sw" style="background:'+r.color+'"></span>'+escapeHtml(r.name)+(r.id===refId?' <span class="dim">(reference)</span>':'')+'</label>').join('')+'<button data-pick="all">All</button><button data-pick="few">Fastest 3</button>';
}
const findRunById = (id) => all.find((run) => run.id === id);
function clicks(e){
  const t=e.target.dataset;
  if(t.ref){refId=t.ref;try{localStorage.setItem('bbx-ref',refId)}catch(x){}all.forEach(r=>r.show=null);render()}
  else if(t.del){const r=findRunById(t.del);if(!e.target.dataset.sure){e.target.dataset.sure=1;e.target.textContent='Delete?';return}dropRun(r.id);all.splice(all.indexOf(r),1);render()}
  else if(t.pick){const top=[...cmp].sort((a,b)=>(timeOf(a)??1e9)-(timeOf(b)??1e9)).slice(0,3);cmp.forEach(r=>r.show=t.pick==='all'||top.includes(r));choose();refresh()}
  else if(t.s){sortDir=sortKey===t.s?-sortDir:['top','avg','thr'].includes(t.s)?-1:1;sortKey=t.s;withAll(overview)}
}
function changes(e){
  const t=e.target.dataset;
  if(t.show){findRunById(t.show).show=e.target.checked;if(tab==='details'){choose();refresh()}else choose()}
  else if(t.name){const r=findRunById(t.name);r.name=e.target.value.trim()||r.name;saveRun(r);choose();refresh()}
}
for(const id of ['chips','board','others']){byId(id).onclick=clicks;byId(id).onchange=changes}
byId('extra').onchange=e=>{extra=e.target.value;buildCharts()};
byId('mapmode').innerHTML=Object.entries(MODES).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('');
byId('mapmode').onchange=drawMap;
byId('unzoom').onclick=()=>{zoom=null;drawCharts()};
async function load(files){
  const errors=[];files=[...files].sort((a,b)=>a.name.replace(/^.*?nfsu2/,'').localeCompare(b.name.replace(/^.*?nfsu2/,'')));
  let n=0;for(const f of files){byId('msg').textContent='Loading '+(++n)+' of '+files.length+'…';await new Promise(r=>setTimeout(r,20));try{
    const text=await f.text(),stamp=f.name.match(/(\d{4})-(\d\d)-(\d\d)_(\d\d)-(\d\d)/);
    if(all.some(r=>r.text===text))throw new Error(f.name+' is already loaded');
    const r=makeRun({id:Date.now()+'-'+String(n).padStart(3,'0'),name:stamp?stamp[3]+'/'+stamp[2]+' '+stamp[4]+':'+stamp[5]:f.name.replace(/\.csv$/i,''),text});
    if(r.n<2)throw new Error(f.name+' has too little driving to analyze');
    all.push(r);focus=r.id;await saveRun(r);
  }catch(e){errors.push(e.message)}}
  render();byId('msg').textContent=errors.join('. ');
}
byId('file').onchange=e=>{load([...e.target.files]);e.target.value=''};
const drop=byId('drop');
addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('on')});
addEventListener('dragleave',()=>drop.classList.remove('on'));
addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('on');load([...e.dataTransfer.files])});
let rt;addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(()=>{if(runs.length){if(tab==='details'){drawCharts();drawMap();closeup();ghost()}else withAll(trend)}},150)});
/* ---------- saved runs ---------- */
const SETUP=['Front lowering','Rear lowering','Front spring','Rear spring','Front shock','Rear shock','Front sway','Rear sway','Steering ratio'];
let dbp=null;
function db(){return dbp||(dbp=new Promise((ok,no)=>{const q=indexedDB.open('blackbox-analyzer',1);q.onupgradeneeded=()=>q.result.createObjectStore('runs',{keyPath:'id'});q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)}))}
async function store(mode,fn){try{const d=await db();return await new Promise((ok,no)=>{const tx=d.transaction('runs',mode),q=fn(tx.objectStore('runs'));tx.oncomplete=()=>ok(q&&q.result);tx.onerror=tx.onabort=()=>no(tx.error)})}catch(e){byId('msg').textContent='This browser would not save the runs, so they will be gone after a reload.'}}
const saveRun=r=>store('readwrite',s=>s.put({id:r.id,name:r.name,text:r.text,setup:r.setup,notes:r.notes}));
const dropRun=id=>store('readwrite',s=>s.delete(id));
const makeRun=rec=>{const r=parse(rec.text,rec.name);Object.assign(r,{id:rec.id,text:rec.text,setup:rec.setup||{},notes:rec.notes||''});prepare(r);return r};
async function restore(){const saved=await store('readonly',s=>s.getAll())||[];saved.sort((a,b)=>a.id<b.id?-1:1);for(const rec of saved){try{all.push(makeRun(rec))}catch(e){}}if(all.length)render()}

/* ---------- finish line ---------- */
function autoFinish(){
  const A=runs[ref],end=A.d[A.n-1],dv=A.c['events.impactDv'];
  if(dv)for(let i=1;i<A.n;i++)if(A.d[i]>end*.9&&dv[i]>30&&A.c['events.impacts'][i]>A.c['events.impacts'][i-1])return Math.max(0,A.d[i]-40);
  return median(runs.filter(r=>r.off<=30).map(r=>r.x[r.n-1]));
}
function setFinish(v){
  const end=runs[ref].d[runs[ref].n-1];all.forEach(r=>r.sk=null);finish=Math.max(100,Math.min(end,v||end));
  try{localStorage.setItem('bbx-finish-'+runs[ref].id,finish)}catch(e){}
  byId('finish').value=(finish/1000).toFixed(3);zoom=null;refresh();
}

/* ---------- where to gain time ---------- */
function detail(r,a,b){
  const s=segment(r,a,b);if(!s)return null;
  let brake=null,apex=a,full=null,min=1e9;
  for(let x=a;x<=b;x+=2){const v=valueAt(r,r.kmh,x);if(v<min){min=v;apex=x}if(brake==null&&r.c.brake&&valueAt(r,r.c.brake,x)>.5)brake=x}
  if(r.c.throttle){let lifted=false;for(let x=a;x<=b;x+=2){const t=valueAt(r,r.c.throttle,x);if(t<.5)lifted=true;else if(lifted&&t>.95&&x>=apex-20){full=x;break}}}
  const hit=eventsOf(r).some(e=>e.label==='Impact'&&hard(r,e)&&r.x[e.i]>=a&&r.x[e.i]<=b);
  return Object.assign(s,{brake,apex,full,hit});
}
function reasons(me,best){
  const w=[];
  if(me.hit&&!best.hit)w.push('hit a wall');
  if(me.brake!=null&&best.brake==null)w.push('braked where the faster run did not');
  else if(me.brake!=null&&best.brake-me.brake>8)w.push('braked '+Math.round(best.brake-me.brake)+' m earlier');
  if(best.in-me.in>5)w.push('arrived '+Math.round(best.in-me.in)+' km/h slower');
  if(best.min-me.min>4)w.push('slowest point '+Math.round(best.min-me.min)+' km/h lower');
  if(me.full!=null&&best.full!=null&&me.full-best.full>10)w.push('full throttle '+Math.round(me.full-best.full)+' m later');
  if(best.out-me.out>5)w.push('left '+Math.round(best.out-me.out)+' km/h slower');
  return w.join(', ')||'small losses throughout';
}
function cornerName(c){return 'Corner '+(c.n+1)+' ('+c.dir+') at '+(c.a/1000).toFixed(2)+' km'}
function gains(){
  const el=byId('gain');
  if(cmp.length<2){el.innerHTML='<tr><td>Load a second run of the same route to see where time can be gained.</td></tr>';return}
  const who=cmp.find(r=>r.id===focus)||cmp[cmp.length-1];focus=who.id;
  byId('focus').innerHTML=cmp.map(r=>'<option value="'+r.id+'"'+(r===who?' selected':'')+'>'+escapeHtml(r.name)+'</option>').join('');
  const rows=[];
  for(const c of corners()){
    const d=cmp.map(r=>detail(r,c.a,c.b)),me=d[cmp.indexOf(who)];if(!me)continue;
    let k=-1;d.forEach((x,i)=>{if(x&&(k<0||x.time<d[k].time))k=i});
    const loss=me.time-d[k].time;if(loss>.03)rows.push({c,loss,k,why:reasons(me,d[k])});
  }
  rows.sort((a,b)=>b.loss-a.loss);
  el.innerHTML=rows.length?'<tr><th>Where</th><th>Lost</th><th>Fastest</th><th>Likely reason</th></tr>'+rows.slice(0,5).map(x=>'<tr data-c="'+x.c.n+'"><td>'+cornerName(x.c)+'</td><td>'+x.loss.toFixed(2)+' s</td><td style="color:'+cmp[x.k].color+'">'+escapeHtml(cmp[x.k].name)+'</td><td class="wrap">'+x.why+'</td></tr>').join(''):'<tr><td>This run is the fastest, or within 0.03 s, in every corner.</td></tr>';
}
function theoretical(){
  const done=runs.map(r=>valueAt(r,r.t,finish));
  if(runs.length<2||!done.some(v=>v!=null)){byId('theory').textContent='Needs two or more runs, at least one reaching the finish.';return}
  let sum=0;for(let a=0;a<finish;a+=500){const b=Math.min(a+500,finish);const ts=runs.map(r=>segment(r,a,b)).filter(Boolean).map(s=>s.time);sum+=Math.min(...ts)}
  const best=Math.min(...done.filter(v=>v!=null));
  byId('theory').innerHTML='<b>'+formatTime(sum)+'</b> from your fastest 500 m sections, '+(best-sum).toFixed(2)+' s under your best full run ('+formatTime(best)+'). Treat it as optimistic: sections from different runs do not always join up at the same speed.';
}

/* ---------- corner close-up ---------- */
let cornerSel=0;
function closeup(){
  const list=corners(),c=list.find(k=>k.n===cornerSel)||list[0];
  byId('cornersel').innerHTML=list.map(k=>'<option value="'+k.n+'"'+(c&&k.n===c.n?' selected':'')+'>'+cornerName(k)+'</option>').join('');
  if(!c)return;
  const [g,w]=fitCanvas(byId('close'),340);
  const lines=runs.map(r=>{const p=[];for(let x=c.a;x<=c.b;x+=3){const px=valueAt(r,r.c['pos.0'],x),py=valueAt(r,r.c['pos.1'],x);if(px!=null)p.push([px,py,x])}return p});
  const all=lines.flat();const xs=all.map(p=>p[0]),ys=all.map(p=>p[1]);
  const a=Math.min(...xs),b=Math.max(...xs),lo=Math.min(...ys),hi=Math.max(...ys),k=Math.min((w-60)/(b-a||1),300/(hi-lo||1));
  const P=p=>[(w-(b-a)*k)/2+(p[0]-a)*k,340-(340-(hi-lo)*k)/2-(p[1]-lo)*k];
  lines.forEach((l,i)=>{if(!l.length)return;g.strokeStyle=COLORS[i%COLORS.length];g.lineWidth=2;g.beginPath();l.forEach((p,j)=>j?g.lineTo(...P(p)):g.moveTo(...P(p)));g.stroke();
    const d=detail(runs[i],c.a,c.b);if(!d)return;
    const mark=(x,sq)=>{if(x==null)return;const p=l.find(q=>q[2]>=x);if(!p)return;const [u,v]=P(p);g.fillStyle=COLORS[i%COLORS.length];g.beginPath();sq?g.rect(u-5,v-5,10,10):g.arc(u,v,5,0,7);g.fill()};
    mark(d.brake,true);mark(d.full,false)});
  if(lines[ref].length){const [u,v]=P(lines[ref][0]);g.fillStyle='#e8eaee';g.font='12px system-ui';g.fillText('entry',u+8,v-8)}
  byId('closekey').innerHTML='Square: braking starts. Circle: back to full throttle. '+runs.map((r,i)=>{const d=detail(r,c.a,c.b);return d?'<span style="color:'+COLORS[i%COLORS.length]+';margin-left:10px">'+escapeHtml(r.name)+': '+d.time.toFixed(2)+' s, slowest '+d.min.toFixed(0)+' km/h</span>':''}).join('');
}

/* ---------- handling ---------- */
function handling(){
  const bands=[['Slow (40 to 120 km/h)',40,120],['Medium (120 to 200)',120,200],['Fast (over 200)',200,1e9]];
  let h='<tr><th>Corner speed</th>'+runs.map((r,i)=>'<th style="color:'+COLORS[i%COLORS.length]+'">'+escapeHtml(r.name)+'</th>').join('')+'</tr>';
  for(const [label,lo,hi] of bands){
    h+='<tr><td>'+label+'</td>'+runs.map(r=>{
      if(!r.slipF||!r.c.steer)return'<td>–</td>';
      const k=[];for(let i=0;i<r.n;i++)if(r.kmh[i]>=lo&&r.kmh[i]<hi&&Math.abs(r.c.steer[i])>.5&&r.d[i]<r.d[r.n-1])k.push(i);
      if(k.length<30)return'<td class="dim">too little data</td>';
      const q=median(k.map(i=>r.slipF[i]))/(median(k.map(i=>r.slipR[i]))||1);
      return '<td>'+(q>1.5?'Understeer':q<.75?'Oversteer':'Balanced')+' <span class="dim">'+q.toFixed(1)+'×</span></td>'}).join('')+'</tr>';
  }
  byId('handling').innerHTML=h;
}

/* ---------- setups ---------- */
function setups(){
  let h='<tr><th>Setting</th>'+runs.map((r,i)=>'<th style="color:'+COLORS[i%COLORS.length]+'">'+escapeHtml(r.name)+'</th>').join('')+'</tr>';
  for(const k of SETUP){
    const differs=new Set(runs.map(r=>r.setup[k]||'').filter(Boolean)).size>1;
    h+='<tr'+(differs?' class="diff"':'')+'><td>'+k+(differs?' (changed)':'')+'</td>'+runs.map((r,i)=>'<td><input data-run="'+i+'" data-key="'+k+'" value="'+escapeHtml(r.setup[k]||'')+'" inputmode="decimal" size="6"></td>').join('')+'</tr>';
  }
  h+='<tr><td>Notes</td>'+runs.map((r,i)=>'<td><input data-run="'+i+'" data-key="notes" value="'+escapeHtml(r.notes)+'" size="18"></td>').join('')+'</tr>';
  byId('setup').innerHTML=h;
}

/* ---------- consistency ---------- */
function consistency(){
  const el=byId('consist');
  if(runs.length<3){el.innerHTML='<tr><td>Needs three or more runs of the same route. You have '+runs.length+'.</td></tr>';return}
  const rows=corners().map(c=>{const t=runs.map(r=>segment(r,c.a,c.b)).filter(Boolean).map(s=>s.time);const m=average(t);return {c,n:t.length,sd:Math.sqrt(average(t.map(v=>(v-m)**2))),lo:Math.min(...t),hi:Math.max(...t)}}).filter(x=>x.n>2).sort((a,b)=>b.sd-a.sd).slice(0,8);
  el.innerHTML='<tr><th>Least consistent</th><th>Best</th><th>Worst</th><th>Typical spread</th></tr>'+rows.map(x=>'<tr data-c="'+x.c.n+'"><td>'+cornerName(x.c)+'</td><td>'+x.lo.toFixed(2)+'</td><td>'+x.hi.toFixed(2)+'</td><td>±'+x.sd.toFixed(2)+' s</td></tr>').join('');
}

/* ---------- ghost replay ---------- */
let clock=0,playing=false,last=0;
const length=()=>Math.max(...runs.map(r=>valueAt(r,r.t,finish)??r.t[r.n-1]));
function ghost(){
  if(!runs.length)return;
  const [g,w]=fitCanvas(byId('ghost'),380),A=runs[ref],X=A.c['pos.0'],Y=A.c['pos.1'];
  let a=1e9,b=-1e9,c=1e9,d=-1e9;for(let i=0;i<A.n;i++){a=Math.min(a,X[i]);b=Math.max(b,X[i]);c=Math.min(c,Y[i]);d=Math.max(d,Y[i])}
  const k=Math.min((w-30)/(b-a||1),350/(d-c||1)),P=(x,y)=>[(w-(b-a)*k)/2+(x-a)*k,380-(380-(d-c)*k)/2-(y-c)*k];
  g.strokeStyle='#4a4e55';g.lineWidth=5;g.beginPath();for(let i=0;i<A.n&&A.d[i]<=finish;i+=3)i?g.lineTo(...P(X[i],Y[i])):g.moveTo(...P(X[i],Y[i]));g.stroke();
  runs.forEach((r,n)=>{const t=Math.min(clock,valueAt(r,r.t,finish)??r.t[r.n-1]);let lo=0,hi=r.n-1;while(lo<hi){const m=(lo+hi)>>1;if(r.t[m]<t)lo=m+1;else hi=m}
    g.fillStyle=COLORS[n%COLORS.length];g.beginPath();g.arc(...P(r.c['pos.0'][lo],r.c['pos.1'][lo]),7-Math.min(n,3),0,7);g.fill()});
  byId('scrub').max=length();byId('scrub').value=clock;byId('clock').textContent=formatTime(clock);
}
function tick(now){if(!playing)return;clock=Math.min(length(),clock+(now-last)/1000*+byId('rate').value);last=now;if(clock>=length())stop();ghost();if(playing)requestAnimationFrame(tick)}
function stop(){playing=false;byId('play').textContent='Play'}

/* run a function with every run of this route, not only the charted ones */
function withAll(fn){const k=runs,i=ref;runs=cmp;ref=cmp.findIndex(r=>r.id===refId);try{fn()}finally{runs=k;ref=i}}
function refresh(){
  if(!cmp.length)return;
  if(tab==='compare'){withAll(()=>{overview();theoretical();consistency()});return}
  runs.forEach((r,i)=>COLORS[i]=r.color);COLORS.length=runs.length;
  summary();gains();tables();closeup();handling();setups();buildCharts();drawMap();ghost();readout();
}
function showTab(t){tab=t;stop();for(const k of ['compare','details']){byId(k).hidden=k!==t;byId('t-'+k).className=k===t?'on':''}refresh()}
byId('t-compare').onclick=()=>showTab('compare');byId('t-details').onclick=()=>showTab('details');

/* ---------- compare tab ---------- */
const timeOf=r=>valueAt(r,r.t,finish);
function stats(r){
  const key=finish.toFixed(1)+refId;if(r.sk===key)return r.st;
  const inside=i=>r.x[i]<=finish,pc=f=>timeShare(r,i=>inside(i)&&f(i))*timeShare(r,()=>true)/(timeShare(r,inside)||1);
  const k=[];for(let i=0;i<r.n;i++)if(inside(i)&&r.kmh[i]>60&&r.c.steer&&Math.abs(r.c.steer[i])>.5)k.push(i);
  const t=timeOf(r);let top=0;for(let i=0;i<r.n;i++)if(inside(i))top=Math.max(top,r.kmh[i]);
  r.sk=key;return r.st={time:t,top,avg:t?finish/t*3.6:null,thr:r.c.throttle?pc(i=>r.c.throttle[i]>.98):null,brk:r.c.brake?pc(i=>r.c.brake[i]>.5):null,
    hits:eventsOf(r).filter(e=>inside(e.i)&&hard(r,e)).length,rough:r.c['wheels.surface.0']?pc(i=>[0,1,2,3].some(w=>String(r.c['wheels.surface.'+w][i]).startsWith('ROUGH'))):null,
    us:r.slipF&&k.length>30?median(k.map(i=>r.slipF[i]))/(median(k.map(i=>r.slipR[i]))||1):null};
}
const COLS=[['time','Time'],['gap','Gap'],['top','Top km/h'],['avg','Avg km/h'],['thr','Full throttle %'],['brk','Braking %'],['hits','Hard hits'],['rough','Rough road %'],['us','Front/rear slip']];
function overview(){
  const done=cmp.filter(r=>timeOf(r)!=null),bestT=done.length?Math.min(...done.map(timeOf)):null,fast=done.find(r=>timeOf(r)===bestT);
  const last=cmp[cmp.length-1],tile=(l,v,sub)=>'<div class="card"><span class="dim">'+l+'</span><b>'+v+'</b><span class="dim">'+sub+'</span></div>';
  byId('tiles').innerHTML=tile('Fastest',fast?formatTime(bestT):'–',fast?escapeHtml(fast.name):'no run reached the finish')
    +tile('Latest run',timeOf(last)!=null?formatTime(timeOf(last)):'Did not finish',timeOf(last)!=null&&fast?(last===fast?'your best so far':'+'+(timeOf(last)-bestT).toFixed(2)+' s off your best'):escapeHtml(last.name))
    +tile('Typical run',done.length?formatTime(median(done.map(timeOf))):'–','middle of '+done.length+' finished')
    +tile('Runs on this route',cmp.length,(finish/1000).toFixed(2)+' km to the finish');
  const rows=cmp.map(r=>{const v=stats(r);return {r,v:Object.assign({},v,{gap:v.time!=null?v.time-bestT:null})}});
  rows.sort((a,b)=>{const x=a.v[sortKey],y=b.v[sortKey];return x==null?1:y==null?-1:(x-y)*sortDir});
  const maxGap=Math.max(.001,...rows.map(x=>x.v.gap||0));
  const f=(k,v)=>v==null?'–':k==='time'?formatTime(v):k==='gap'?(v?'+'+v.toFixed(2)+'<span class="bar" style="width:'+Math.max(2,60*v/maxGap)+'px;background:var(--dim)"></span>':'best'):k==='us'?v.toFixed(1)+'×':k==='top'||k==='avg'?v.toFixed(0):k==='hits'?v:v.toFixed(1);
  byId('board').innerHTML='<tr><th>Run</th>'+COLS.map(c=>'<th data-s="'+c[0]+'">'+c[1]+(sortKey===c[0]?(sortDir>0?' ▲':' ▼'):'')+'</th>').join('')+'<th></th></tr>'+rows.map(({r,v})=>
    '<tr><td><input type="checkbox" data-show="'+r.id+'" title="Show in Details charts"'+(r.show||r.id===refId?' checked':'')+(r.id===refId?' disabled':'')+'> <span class="sw" style="background:'+r.color+'"></span><input data-name="'+r.id+'" value="'+escapeHtml(r.name)+'" size="11" aria-label="Run name"> <span class="dim">'+escapeHtml(r.c.carModel?r.c.carModel[0]:'')+'</span></td>'+
    COLS.map(([k])=>'<td'+(k==='time'&&v.time===bestT?' class="best"':'')+'>'+(k==='time'&&v.time==null?'<span class="warn">stopped at '+(r.x[r.n-1]/1000).toFixed(1)+' km</span>':f(k,v[k]))+'</td>').join('')+
    '<td>'+(r.id===refId?'<b>reference</b>':'<button data-ref="'+r.id+'" title="Compare the others against this run">Set ref</button>')+' <button data-del="'+r.id+'" title="Delete">×</button></td></tr>').join('');
  const other=all.filter(r=>!cmp.includes(r));
  byId('others').innerHTML=other.length?'<p>Other routes, left out: '+other.map(r=>escapeHtml(r.name)+(r.d[r.n-1]<200?' (too short to compare)':' <button data-ref="'+r.id+'">Compare this route</button>')+' <button data-del="'+r.id+'">×</button>').join(' &nbsp; ')+'</p>':'';
  const secs=[];for(let a=0;a<finish-50;a+=500)secs.push([a,a+500>finish-50?finish:a+500]);
  const grid=rows.map(x=>secs.map(s=>segment(x.r,s[0],s[1])?.time??null));
  const mins=secs.map((_,j)=>Math.min(...grid.map(g=>g[j]??Infinity)));
  byId('heat').innerHTML='<tr><th>Run</th>'+secs.map(s=>'<th>'+(s[0]/1000).toFixed(1)+' km</th>').join('')+'</tr>'+rows.map((x,i)=>'<tr><td style="color:'+x.r.color+'">'+escapeHtml(x.r.name)+'</td>'+grid[i].map((t,j)=>{
    if(t==null)return'<td class="dim">–</td>';const l=t-mins[j];return '<td style="background:'+(l<.005?'#6f8cf055':'rgba(229,72,77,'+Math.min(.65,l/1.2).toFixed(2)+')')+'">'+(l<.005?'best':'+'+l.toFixed(2))+'</td>'}).join('')+'</tr>').join('');
  trend();
}
function trend(){
  const [g,w]=fitCanvas(byId('trend'),200),pts=cmp.map((r,i)=>({r,i,t:timeOf(r)})).filter(p=>p.t!=null);
  g.font='11px system-ui';g.fillStyle='#949aa4';
  if(pts.length<2){g.fillText('Needs two or more finished runs.',10,20);return}
  const lo=Math.min(...pts.map(p=>p.t)),hi=Math.max(...pts.map(p=>p.t))||lo+1;
  const X=i=>60+(w-90)*i/(pts.length-1),Y=t=>20+150*(t-lo)/(hi-lo||1);
  g.fillText(formatTime(lo),4,24);g.fillText(formatTime(hi),4,174);g.fillText('faster is higher',60,196);
  g.strokeStyle='#4a4e55';g.beginPath();pts.forEach((p,i)=>i?g.lineTo(X(i),Y(p.t)):g.moveTo(X(i),Y(p.t)));g.stroke();
  pts.forEach((p,i)=>{g.fillStyle=p.r.color;g.beginPath();g.arc(X(i),Y(p.t),5,0,7);g.fill();if(pts.length<=12){g.fillStyle='#949aa4';g.textAlign='center';g.fillText(String(p.r.name).slice(0,14),X(i),Y(p.t)-9);g.textAlign='left'}});
}

byId('play').onclick=()=>{if(playing)return stop();if(clock>=length())clock=0;playing=true;byId('play').textContent='Pause';last=performance.now();requestAnimationFrame(tick)};
byId('scrub').oninput=e=>{stop();clock=+e.target.value;ghost()};
byId('finish').onchange=e=>setFinish(e.target.value*1000);
byId('finishauto').onclick=()=>setFinish(autoFinish());
byId('finishzoom').onclick=()=>{if(zoom)setFinish(zoom[1]);else byId('msg').textContent='Drag across a chart first. The finish goes at the right edge of the zoom.'};
byId('focus').onchange=e=>{focus=e.target.value;gains()};
byId('cornersel').onchange=e=>{cornerSel=+e.target.value;closeup()};
byId('cornersort').onchange=()=>tables();
for(const id of ['gain','consist'])byId(id).onclick=e=>{const tr=e.target.closest('tr[data-c]');if(!tr)return;cornerSel=+tr.dataset.c;closeup();byId('close').scrollIntoView({block:'center'})};
byId('setup').onchange=e=>{const d=e.target.dataset,r=runs[+d.run];if(d.key==='notes')r.notes=e.target.value;else r.setup[d.key]=e.target.value;saveRun(r);const rows=byId('setup').rows;SETUP.forEach((k,i)=>{const diff=new Set(runs.map(q=>q.setup[k]||'').filter(Boolean)).size>1;rows[i+1].className=diff?'diff':'';rows[i+1].cells[0].textContent=k+(diff?' (changed)':'')})};
restore();

// Only used when this page is embedded by the BLACKBOX panel: the panel hands
// over the finished take as a CSV file over postMessage, and this page loads it
// like a dropped file. Opened on its own, none of this runs.
(() => {
  'use strict';

  if (window.parent === window) return;
  document.documentElement.classList.add('bbx-embed');

  const MESSAGE = {
    TAKE: 'nfsu2-blackbox-csv',
    READY: 'nfsu2-blackbox-ready',
    CLOSE: 'nfsu2-blackbox-close',
    LOADING: 'nfsu2-blackbox-loading',
    LOADED: 'nfsu2-blackbox-loaded',
  };

  function postToHost(message) {
    try {
      window.parent.postMessage(message, '*');
    } catch (_) {
      // The host window is gone; there is nothing left to tell.
    }
  }

  window.addEventListener('message', (event) => {
    const message = event.data;
    if (!message || typeof message !== 'object' || message.type !== MESSAGE.TAKE) return;

    const name = message.name || 'blackbox.csv';

    // The same take opened twice must not be added twice.
    if (Array.isArray(all) && all.some((run) => run.text === message.csv)) {
      postToHost({ type: MESSAGE.LOADED, name });
      return;
    }

    postToHost({ type: MESSAGE.LOADING, name });
    // load() takes anything with a name and an async text(), like a File.
    load([{ name, text: async () => message.csv }]).then(() => {
      postToHost({ type: MESSAGE.LOADED, name });
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') postToHost({ type: MESSAGE.CLOSE });
  });

  postToHost({ type: MESSAGE.READY });
})();
