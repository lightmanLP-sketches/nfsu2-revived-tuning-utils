// A single web page that replays the selected laps in any browser, no analyzer needed.
import { say, translator } from '../../common/i18n/Translator';

export function createReplayPage(deps) {
  const { selected, refPoints, indexAt, spd, label, route, unit, saveFile, stampName } = deps;

    function replayPage() {
      const list = selected().slice(0, 8),
        pts = refPoints().map((p) => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]);
      const cars = list.map((s) => {
        const end = s.end == null ? s.time : s.end,
          f = [];
        for (let t = 0; ; t += 0.1) {
          const q = Math.min(t, end),
            i = indexAt(s, q);
          f.push([
            Math.round(s.c['pos_x'][i] * 10) / 10,
            Math.round(s.c['pos_y'][i] * 10) / 10,
            Math.round(spd(s.kmh[i])),
            s.c.gear ? s.c.gear[i] : 0,
            s.c.throttle ? Math.round(s.c.throttle[i] * 100) : 0,
            s.c.brake ? Math.round(s.c.brake[i] * 100) : 0,
          ]);
          if (t >= end) break;
        }
        return { n: label(s), car: s.car, c: s.color, time: end, f };
      });
      const words = {
        play: say('Play'), pause: say('Pause'), replay: say('ghost replay'), gear: say('gear'), throttle: say('throttle'), brake: say('brake'), finished: say('finished'),
      };
      const data = JSON.stringify({ title: route().name, unit: unit(), pts, cars, words }).replace(/</g, '\\u003c');
      return (
        '<!DOCTYPE html><html lang="' + translator.language + '"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + say('Ghost replay') + '</title><style>body{margin:0;background:#111215;color:#e9ebef;font:14px system-ui,sans-serif;padding:14px}canvas{width:100%;height:70vh;background:#1a1c21;border-radius:12px}.r{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:8px 0}input[type=range]{flex:1}button,select{font:inherit;padding:6px 14px}.d{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px}</style><h2 id="h"></h2><div class="r"><button id="p">' + words.play + '</button><input id="s" type="range" min="0" step="0.01" value="0"><b id="t"></b><select id="v"><option value=".5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select><label><input type="checkbox" id="f"> ' + say('Follow first car') + '</label></div><canvas id="c"></canvas><div id="l"></div><script>const D=' +
        data +
        ';' +
        'const $=id=>document.getElementById(id),c=$("c"),g=c.getContext("2d"),dur=Math.max(...D.cars.map(k=>k.time));let t=0,on=false,last=0;$("h").textContent=D.title+" · "+D.words.replay;$("s").max=dur;' +
        'function draw(){const w=c.clientWidth,h=c.clientHeight;c.width=w;c.height=h;let a=1e9,b=-1e9,d=1e9,e=-1e9;for(const p of D.pts){a=Math.min(a,p[0]);b=Math.max(b,p[0]);d=Math.min(d,p[1]);e=Math.max(e,p[1])}const at=k=>{const x=Math.min(t,k.time)*10,i=Math.min(k.f.length-1,Math.floor(x)),j=Math.min(k.f.length-1,i+1),q=k.f[i].slice(),r=x-i;q[0]+=(k.f[j][0]-q[0])*r;q[1]+=(k.f[j][1]-q[1])*r;return q};let s=Math.min((w-40)/(b-a),(h-40)/(e-d)),x=(a+b)/2,y=(d+e)/2;const F=$("f").checked;if(F){const q=at(D.cars[0]);s=Math.min(w,h)/260;x=q[0];y=q[1]}const P=p=>[w/2+(p[0]-x)*s,h/2-(p[1]-y)*s];g.strokeStyle="#454954";g.lineWidth=F?22:5;g.lineCap=g.lineJoin="round";g.beginPath();D.pts.forEach((p,i)=>i?g.lineTo(...P(p)):g.moveTo(...P(p)));g.stroke();let html="";for(const k of D.cars){const q=at(k);g.fillStyle=k.c;g.beginPath();g.arc(...P(q),8,0,7);g.fill();html+="<div class=r><span><i class=d style=background:"+k.c+"></i>"+k.n.replace(/[&<>]/g,"")+"</span><b>"+q[2]+" "+D.unit+"</b><span>"+D.words.gear+" "+(q[3]<0?"R":q[3])+" · "+D.words.throttle+" "+q[4]+"% · "+D.words.brake+" "+q[5]+"%"+(t>=k.time?" · "+D.words.finished+" "+k.time.toFixed(2)+" s":"")+"</span></div>"}$("l").innerHTML=html;$("s").value=t;$("t").textContent=t.toFixed(2)+" s"}' +
        'function tick(n){if(!on)return;t=Math.min(dur,t+(n-last)/1000*$("v").value);last=n;if(t>=dur){on=false;$("p").textContent=D.words.play}draw();if(on)requestAnimationFrame(tick)}$("p").onclick=()=>{on=!on;if(on){if(t>=dur)t=0;last=performance.now();requestAnimationFrame(tick)}$("p").textContent=on?D.words.pause:D.words.play};$("s").oninput=e=>{t=+e.target.value;draw()};$("f").onchange=draw;onresize=draw;draw();<\/script></html>'
      );
    }
    const saveReplayPage = () =>
      saveFile(stampName('ghost-replay', 'html'), new Blob([replayPage()], { type: 'text/html' }));

  return { saveReplayPage };
}
