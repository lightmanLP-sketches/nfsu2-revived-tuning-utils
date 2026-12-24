// Standalone widget bootstrap for the live overlay: wires widget feeds, settings
// and the in-session delta service, then mounts only the live content (parts) into
// the widget page. It does not create a Blackbox panel or an overlay window.
import { connectCarFeed } from '../../../common/feed';
import { installDelta } from '../../../blackbox/delta/DeltaRuntime';
import { widgetApi } from '../../../common/widget-api';
import { attachLiveContent } from '../../content';

declare const __LIVE_FULL__: boolean;
declare const __LIVE_PARTS__: string[];

const THEMES = ['ug', 'map', 'min', 'retro', 'digi', 'claude'];

function settingsRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}

export function installLiveWidget(): void {
  const api = widgetApi();
  const full = typeof __LIVE_FULL__ !== 'undefined' ? __LIVE_FULL__ : true;
  const parts = typeof __LIVE_PARTS__ !== 'undefined' ? __LIVE_PARTS__ : [];
  const themeRef = { value: 'ug' };

  window.SLPTuningUtils_NFSU2Common = {
    get: (key: string) => (key === 'hotkey' ? '' : undefined),
    base: (part: string) => (part === 'live' ? themeRef.value : 'ug'),
    liveLook: () => null,
    refresh: () => {},
    restyle: () => {},
    on: () => {},
    mount: () => {},
  };
  window.SLPTuningUtils_NFSU2Theme = { refresh: () => {}, message: () => null };

  const apiSettings = (): Record<string, unknown> => settingsRecord(api?.settings);
  const initial = apiSettings();
  (window as any).SLPTuningUtils_NFSU2BrakingOpts = {
    lead: Number(initial.cue_lead) || 3,
    lift: initial.cue_lift !== false,
    throttle: initial.cue_throttle !== false,
  };

  connectCarFeed('nfsu2-blackbox-feed');
  installDelta();

  const root = document.createElement('div');
  root.className = 'bxl-widget';
  document.body.appendChild(root);
  const ctx = attachLiveContent(root);
  if (!ctx) return;

  const applySettings = (input: unknown): void => {
    const settings = settingsRecord(input);
    const state = ctx.state;
    const known: string[] = ctx.catalog.WIDGETS.map((widget) => widget[0]);
    const defaultShow = new Set(full ? ['delta', 'cue', 'dial', 'pedals', 'race'] : parts);
    const show = full
      ? known.filter((id) => {
        const wanted = settings['show_' + id];
        return wanted !== undefined ? Boolean(wanted) : defaultShow.has(id);
      })
      : parts.filter((id) => known.includes(id));
    state.show = show.length ? show : (parts.length ? parts : ['dial']);
    state.noSpeedo = false;
    state.free = false;
    state.columns = 1;
    state.reversed = false;
    state.w = 280;
    // Keep the overlay's own default placement: an unconfigured host mode profile
    // applies no transform, and pinning these to 0 puts every live widget top-left.
    state.x = null;
    state.y = null;
    state.fps = 'game';
    state.locked = false;
    state.bare = Boolean(settings.bare);
    state.outline = settings.outline === 'off' || settings.outline === 'strong' ? settings.outline : 'normal';
    const plate = Number(settings.plate);
    state.plate = Number.isFinite(plate) ? Math.min(0.85, Math.max(0, plate)) : 0.15;
    themeRef.value = typeof settings.theme === 'string' && THEMES.includes(settings.theme) ? settings.theme : 'ug';
    state.style = {};
    for (const id of known) {
      const list = ctx.catalog.STYLES[id];
      if (!list || !list.length) continue;
      const wanted = full ? settings['style_' + id] : settings.style;
      state.style[id] = list.some((option) => option.id === wanted) ? wanted as string : list[0].id;
    }
    (window as any).SLPTuningUtils_NFSU2BrakingOpts = {
      lead: Number(settings.cue_lead) || 3,
      lift: settings.cue_lift !== false,
      throttle: settings.cue_throttle !== false,
    };
    const delta = window.SLPTuningUtils_NFSU2Delta;
    if (delta && typeof delta.setTarget === 'function') {
      const target = settings.delta_target === 'newest' || settings.delta_target === 'ideal' ? settings.delta_target : 'best';
      delta.setTarget(target, '');
    }
  };

  applySettings(apiSettings());
  ctx.changed();
  if (api && typeof api.on === 'function') {
    api.on('settings', (settings) => {
      applySettings(settings);
      ctx.changed();
    });
  }
}
