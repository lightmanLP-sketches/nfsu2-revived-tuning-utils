// Ghost replay as a video. Every frame is drawn and encoded on its own, so the video plays
// smoothly however fast the computer is; browsers without WebCodecs record the canvas.
import type { CanvasText, ElementLookup, EscapeHtml, SelectedSegments, TimeText } from '../contracts';
import type { ReplayFrameOptions, ReplayMoment, RouteGroup, Segment, Settings, ThemePalette } from '../model';
import { type EncodedFrame, webmFile } from './webm';

type VideoDeps = {
  $: ElementLookup;
  document: Document;
  esc: EscapeHtml;
  settings: () => Settings;
  canvas: (w: number, h: number, scale?: number, bg?: string) => [HTMLCanvasElement, CanvasRenderingContext2D];
  text: CanvasText;
  drawRace: (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, list: Segment[], t: number, options?: ReplayFrameOptions) => unknown;
  /** the options of a frame with the slow motion and the caption of a key moment, when one is on */
  momentOpts: (list: Segment[], options: ReplayFrameOptions) => ReplayFrameOptions;
  momentNow: (list: Segment[], t: number, options: ReplayFrameOptions) => { w: number } | null;
  momentsOf: (list: Segment[]) => ReplayMoment[];
  /** the replay as it is on the screen: camera, tags, trails */
  camera: (list: Segment[]) => ReplayFrameOptions;
  selected: SelectedSegments;
  span: (list: Segment[]) => number;
  refPoints: () => import('../contracts').WorldPoint[];
  route: () => RouteGroup;
  clip: () => { title: string } | null;
  stop: () => void;
  job: (text: string, options?: { stop?: () => void }) => void;
  msg: (text: string) => void;
  toast: (text: string) => void;
  theme: () => ThemePalette;
  setTheme: (theme: ThemePalette) => void;
  fmtT: TimeText;
};

interface VideoState {
  pct: number;
  title: string;
  isCancelled: boolean;
  blob?: Blob;
  url?: string;
  ext?: string;
}
/** One video being made: where its frames are drawn and when each one is. */
interface Take {
  state: VideoState;
  picture: HTMLCanvasElement;
  /** draws frame n */
  draw: (n: number) => void;
  frames: number;
  fps: number;
  bitrate: number;
}
type Codec = 'vp8' | 'vp9';

const WIDTH = 1280;
const HEIGHT = 720;
const HEAD = 50;
const FULL_HD = 1.5;
const MOST_LAPS = 8;
const STILL_BEFORE_S = 0.6;
const STILL_AFTER_S = 1;
const KEY_FRAME_EVERY_S = 2;
const MOST_QUEUED = 4;
const BITRATE = { hd: 7e6, fullHd: 12e6 };
const ENCODERS: [Codec, string][] = [['vp9', 'vp09.00.40.08'], ['vp9', 'vp09.00.10.08'], ['vp8', 'vp8']];
const RECORDER_TYPES = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];

const pause = (ms = 0): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export class ReplayVideo {
  private current: VideoState | null = null;

  constructor(private readonly deps: VideoDeps) {}

  state = (): VideoState | null => this.current;

  private get place(): HTMLElement | null {
    return this.deps.$('videoout');
  }

  render = (): void => {
    const { place, current } = this;
    if (!place || !current) return;
    const { esc } = this.deps;
    if (!current.blob) {
      place.innerHTML =
        '<div class="card" style="margin-top:10px"><div class="row" style="margin:0"><div class="spin" style="width:18px;height:18px;margin:0;border-width:2px"></div><b>Making the video…</b> <span class="vpct">' +
        current.pct + '%</span></div><div class="meter"><i class="vbar" style="width:' + current.pct +
        '%;background:var(--acc)"></i></div><span class="dim">Every frame is drawn on its own, so the video plays smoothly however fast this computer is. You can keep using the analyzer meanwhile.</span></div>';
      return;
    }
    place.innerHTML =
      '<div class="card" style="margin-top:10px"><div class="row" style="margin:0"><b style="margin-right:auto">Video ready: ' + esc(current.title) + ' (' + (current.blob.size / 1e6).toFixed(1) +
      ' MB)</b><button class="primary" data-act="vsave">Save video</button><button data-act="vclose" title="Remove this video">× Close</button></div><video controls muted style="display:block;max-width:100%;max-height:60vh;margin-top:8px"></video></div>';
    (place.querySelector('video') as HTMLVideoElement).src = current.url as string;
  };

  drop = (): void => {
    if (!this.current?.blob) return;
    URL.revokeObjectURL(this.current.url as string);
    this.clear();
  };

  private clear(): void {
    this.current = null;
    if (this.place) this.place.innerHTML = '';
  }

  /** The options the race is drawn with: the camera picked for the video, the rest as on the screen. */
  private frameOptions(list: Segment[]): ReplayFrameOptions {
    const { camera, refPoints, momentsOf, settings } = this.deps;
    const { vcam, vslow, marks } = settings();
    const moments = momentsOf(list);
    return {
      ...camera(list),
      ...(vcam && vcam !== 'same' ? { cam: vcam, zoomMul: 1, px: 0, py: 0 } : {}),
      ease: { live: true, clock: 0 },
      pts: refPoints(),
      moments,
      marks: marks ? moments : null,
      slowmo: vslow,
    };
  }

  /** The replay's clock for every frame, worked out first, so the frames are evenly spaced. */
  private clockOf(list: Segment[], options: ReplayFrameOptions, speed: number, fps: number): number[] {
    const { momentNow, settings, span } = this.deps;
    const length = span(list);
    const times = new Array<number>(Math.round(fps * STILL_BEFORE_S)).fill(0);
    for (let t = 0; t < length; ) {
      times.push(t);
      const moment = momentNow(list, t, options);
      t += (speed / fps) * (moment ? 1 + (settings().slowrate - 1) * moment.w : 1);
    }
    return times.concat(new Array<number>(Math.round(fps * STILL_AFTER_S)).fill(length));
  }

  private takeOf(state: VideoState, speed: number): Take {
    const { settings, selected, canvas, theme, setTheme, drawRace, momentOpts, text, fmtT } = this.deps;
    const isFullHd = settings().vq === '1080';
    const fps = Number(settings().vfps) || 30;
    const list = selected().slice(0, MOST_LAPS);
    const [picture, g] = canvas(WIDTH, HEIGHT, isFullHd ? FULL_HD : 1);
    const look = theme();
    const options = { ...this.frameOptions(list), paper: look.bg };
    const times = this.clockOf(list, options, speed, fps);
    const draw = (n: number): void => {
      const screenLook = theme();
      setTheme(look);
      try {
        if (options.ease) options.ease.clock = (n * 1000) / fps;
        g.fillStyle = look.bg;
        g.fillRect(0, 0, WIDTH, HEIGHT);
        drawRace(g, 0, HEAD, WIDTH, HEIGHT - HEAD, list, times[n], momentOpts(list, { ...options, t: times[n] }));
        text(g, state.title, 20, 32, 20, look.fg, 700);
        text(g, fmtT(times[n]), WIDTH - 20, 34, 24, look.fg, 700, 'right');
        text(g, 'BLACKBOX', 16, HEIGHT - 12, 12, look.dim, 800);
      } finally {
        // a frame that fails must not leave the screen in the video's look
        setTheme(screenLook);
      }
    };
    return { state, picture, draw, frames: times.length, fps, bitrate: isFullHd ? BITRATE.fullHd : BITRATE.hd };
  }

  private showProgress(state: VideoState, pct: number): void {
    state.pct = pct;
    this.deps.job('Making the video… ' + pct + '%', { stop: () => (state.isCancelled = true) });
    const bar = this.place?.querySelector<HTMLElement>('.vbar');
    if (!bar) return;
    bar.style.width = pct + '%';
    (this.place?.querySelector('.vpct') as HTMLElement).textContent = pct + '%';
  }

  private async encoderFor({ picture, bitrate, fps }: Take): Promise<{ codec: Codec; config: VideoEncoderConfig } | null> {
    if (typeof VideoEncoder !== 'function' || typeof VideoFrame !== 'function') return null;
    for (const [codec, name] of ENCODERS) {
      const config: VideoEncoderConfig = { codec: name, width: picture.width, height: picture.height, bitrate, framerate: fps };
      const support = await VideoEncoder.isConfigSupported(config).catch(() => null);
      if (support?.supported) return { codec, config };
    }
    return null;
  }

  private async encode(take: Take): Promise<Blob | null> {
    const chosen = await this.encoderFor(take);
    if (!chosen) return null;
    const { state, picture, frames, fps } = take;
    const encoded: EncodedFrame[] = [];
    const failures: Error[] = [];
    const encoder = new VideoEncoder({
      output: (chunk) => {
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        encoded.push({ data, time: Math.round(chunk.timestamp / 1000), isKey: chunk.type === 'key' });
      },
      error: (error) => failures.push(error),
    });
    encoder.configure(chosen.config);
    for (let n = 0; n < frames && !state.isCancelled && !failures.length; n++) {
      take.draw(n);
      const frame = new VideoFrame(picture, { timestamp: Math.round((n * 1e6) / fps), duration: Math.round(1e6 / fps) });
      encoder.encode(frame, { keyFrame: n % (fps * KEY_FRAME_EVERY_S) === 0 });
      frame.close();
      while (encoder.encodeQueueSize > MOST_QUEUED) await pause(4);
      const pct = Math.round((100 * n) / frames);
      if (pct === state.pct) continue;
      this.showProgress(state, pct);
      await pause();
    }
    if (!state.isCancelled && !failures.length) await encoder.flush();
    if (encoder.state !== 'closed') encoder.close();
    if (failures.length) throw failures[0];
    return webmFile(encoded, picture.width, picture.height, chosen.codec, (frames * 1000) / fps);
  }

  /** Records the canvas, one frame per tick, at the same even spacing. */
  private async record(take: Take): Promise<Blob | null> {
    const type = typeof MediaRecorder === 'function' && 'captureStream' in take.picture ? RECORDER_TYPES.find((each) => MediaRecorder.isTypeSupported(each)) : undefined;
    if (!type) return null;
    const { state, picture, frames, fps, bitrate } = take;
    const stream = picture.captureStream(0);
    const track = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack;
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: bitrate });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data);
    const stopped = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));
    recorder.start(500);
    for (let n = 0; n < frames && !state.isCancelled; n++) {
      const due = performance.now() + 1000 / fps;
      take.draw(n);
      track.requestFrame();
      if (n % fps === 0) this.showProgress(state, Math.round((100 * n) / frames));
      await pause(Math.max(0, due - performance.now()));
    }
    recorder.stop();
    await stopped;
    stream.getTracks().forEach((each) => each.stop());
    return new Blob(chunks, { type: type.split(';')[0] });
  }

  make = async (speed: number): Promise<void> => {
    const { msg, toast, job, stop, route, clip } = this.deps;
    if (this.current && !this.current.blob) return msg('A video is already being made.');
    stop();
    this.drop();
    const stretch = clip();
    const state: VideoState = { pct: 0, title: route().name + (stretch ? ' · ' + stretch.title : ''), isCancelled: false };
    this.current = state;
    this.showProgress(state, 0);
    this.render();
    this.place?.scrollIntoView({ block: 'nearest' });
    let blob: Blob | null = null;
    try {
      const take = this.takeOf(state, speed);
      blob = (await this.encode(take)) ?? (await this.record(take));
    } catch (error) {
      job('');
      this.clear();
      return msg('The video could not be made: ' + (error instanceof Error ? error.message : String(error)));
    }
    job('');
    if (state.isCancelled || !blob) {
      this.clear();
      return msg(state.isCancelled ? 'Video cancelled.' : 'This browser cannot make videos. Use Download replay page instead.');
    }
    state.blob = blob;
    state.url = URL.createObjectURL(blob);
    state.ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
    this.render();
    if (this.place) this.place.scrollIntoView({ block: 'nearest' });
    else toast('Video ready. It is on Replay and on Export & share.');
  };
}
