// Ghost replay recording: draws the replay into a canvas, records it with
// MediaRecorder and keeps the result for the Save video button.
export function createVideo(deps) {
  const { $, esc, canvas, text, drawRace, drawHud, selected, span, clipOff, refPoints } = deps;
  const { route, clip, camera, stop, job, msg, toast, theme, setTheme, fmtT, document } = deps;

    interface VideoState { pct: number; title: string; blob?: Blob; url?: string; ext?: string }
    let video: VideoState | null = null;
    function renderVideo() {
      const out = $('videoout');
      if (!out || !video) return;
      const v = video;
      if (!v.blob) {
        out.innerHTML =
          '<div class="card" style="margin-top:10px"><div class="row" style="margin:0"><div class="spin" style="width:18px;height:18px;margin:0;border-width:2px"></div><b>Recording video…</b> <span class="vpct">' +
          v.pct +
          '%</span></div><div class="meter"><i class="vbar" style="width:' +
          v.pct +
          '%;background:var(--acc)"></i></div><span class="dim">You can use other tabs of the analyzer meanwhile. Keep this browser tab in front.</span></div>';
        return;
      }
      out.innerHTML =
        '<div class="card" style="margin-top:10px"><div class="row" style="margin:0"><b style="margin-right:auto">Video ready: ' +
        esc(v.title) +
        ' (' +
        (v.blob.size / 1e6).toFixed(1) +
        ' MB)</b><button class="primary" data-act="vsave">Save video</button><button data-act="vclose" title="Remove this video">× Close</button></div><video controls muted style="display:block;max-width:100%;max-height:60vh;margin-top:8px"></video></div>';
      out.querySelector('video').src = v.url;
    }
    function dropVideo() {
      if (!video?.blob) return;
      URL.revokeObjectURL(video.url);
      video = null;
      const out = $('videoout');
      if (out) out.innerHTML = '';
    }
    async function makeVideo(speed) {
      if (video && !video.blob) return msg('A video is already recording.');
      const no = 'This browser cannot record video. Use Download replay page instead.';
      if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return msg(no);
      const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find((t) =>
        MediaRecorder.isTypeSupported(t),
      );
      if (!type) return msg(no);
      stop();
      dropVideo();
      const list = selected().slice(0, 8),
        dur = span(list),
        [cv, g] = canvas(1280, 720),
        shot = theme(),
        opt = { ...(camera ? camera(list) : {}), pts: refPoints(), off: clipOff(list) },
        title = route().name + (clip() ? ' · ' + clip().title : '');
      let cancelled = false;
      const me: VideoState = (video = { pct: 0, title });
      const show = () => job('Recording video… ' + me.pct + '%', { stop: () => (cancelled = true) });
      show();
      renderVideo();
      $('videoout')?.scrollIntoView({ block: 'nearest' });
      const frame = (t) => {
        const k = theme();
        setTheme(shot);
        try {
          g.fillStyle = theme().bg;
          g.fillRect(0, 0, 1280, 720);
          const now = drawRace(g, 0, 50, 960, 670, list, t, opt);
          drawHud(g, 975, 60, 290, list, now);
          text(g, title, 20, 32, 20, theme().fg, 700);
          text(g, fmtT(t), 960, 34, 24, theme().fg, 700, 'right');
        } finally {
          setTheme(k); // one bad frame must not leave the rest of the recording in the shot palette
        }
      };
      frame(0);
      const stream = cv.captureStream(30),
        rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 5e6 }),
        chunks = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      const done = new Promise<void>((ok) => (rec.onstop = () => ok()));
      rec.start(500);
      const start = performance.now();
      await new Promise<void>((ok) => {
        const step = () => {
          const t = Math.max(0, (performance.now() - start) / 1000 - 0.5) * speed;
          frame(Math.min(t, dur));
          const pct = Math.round(Math.min(100, (100 * t) / dur));
          if (pct !== me.pct) {
            me.pct = pct;
            show();
            const b = document.querySelector('.vbar');
            if (b) {
              b.style.width = pct + '%';
              document.querySelector('.vpct').textContent = pct + '%';
            }
          }
          if (cancelled || t >= dur + speed) return ok();
          setTimeout(step, 33);
        };
        step();
      });
      rec.stop();
      await done;
      stream.getTracks().forEach((t) => t.stop());
      job('');
      if (cancelled) {
        video = null;
        const out = $('videoout');
        if (out) out.innerHTML = '';
        return msg('Video cancelled.');
      }
      me.blob = new Blob(chunks, { type: type.split(';')[0] });
      me.url = URL.createObjectURL(me.blob);
      me.ext = type.includes('mp4') ? 'mp4' : 'webm';
      renderVideo();
      if ($('videoout')) $('videoout').scrollIntoView({ block: 'nearest' });
      else toast('Video ready. It is on the Replay tab.');
    }

  return { renderVideo, dropVideo, makeVideo, state: () => video };
}
