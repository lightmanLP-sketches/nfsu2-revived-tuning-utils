// Standalone widget bootstrap for the live overlay: wires widget feeds, settings
// and the shared delta service explicitly, then mounts only the live content into
// the widget page. It does not touch Blackbox globals or create an overlay window.
import { connectCarFeed } from '@nfsu2/common/feed';
import { DeltaService } from '@nfsu2/delta/DeltaRuntime';
import { widgetApi } from '@nfsu2/common/widget-api';
import { isWidgetCorner, placeInCorner } from '@nfsu2/common/ui/widget-corner';
import { attachLiveContent } from '../../content';
import { widgetShowList } from '../../widget-selection';
import type { CommonApi } from '@nfsu2/common/bridge/PageBridge';
import type { BrakingOptions, DeltaSnapshot } from '../../types';

declare const __LIVE_FULL__: boolean;
declare const __LIVE_PARTS__: string[];

const THEMES = ['ug', 'map', 'min', 'retro', 'digi', 'claude'];

function settingsRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}

function widgetCommon(themeRef: { value: string }): CommonApi {
  return {
    get: () => undefined,
    base: (part: string) => (part === 'live' ? themeRef.value : 'ug'),
    liveLook: () => null,
    refresh: () => {},
    restyle: () => {},
    on: () => {},
    mount: () => {},
  };
}

export function installLiveWidget(): void {
  const api = widgetApi();
  const full = typeof __LIVE_FULL__ !== 'undefined' ? __LIVE_FULL__ : true;
  const parts = typeof __LIVE_PARTS__ !== 'undefined' ? __LIVE_PARTS__ : [];
  const themeRef = { value: 'ug' };

  const apiSettings = (): Record<string, unknown> => settingsRecord(api?.settings);
  const initial = apiSettings();
  const zoneRpm = (value: unknown): number => {
    const rpm = Number(value);
    return Number.isFinite(rpm) && rpm > 0 ? Math.min(13000, Math.round(rpm)) : 0;
  };
  const brakingOf = (settings: Record<string, unknown>): BrakingOptions => ({
    lead: Number(settings.cue_lead) || 3,
    lift: settings.cue_lift !== false,
    throttle: settings.cue_throttle !== false,
  });

  const delta = new DeltaService();
  const deltaHost = {
    available: true,
    install: () => delta.install({ publish: false }),
    read: () => delta.read() as unknown as DeltaSnapshot,
    setTarget: (mode: string, pick: string) => delta.setTarget(mode, pick),
  };
  deltaHost.install();
  connectCarFeed('nfsu2-blackbox-feed');

  const root = document.createElement('div');
  root.className = 'bxl-widget';
  document.body.appendChild(root);
  const ctx = attachLiveContent(root, {
    common: widgetCommon(themeRef),
    delta: deltaHost,
    braking: brakingOf(initial),
  });
  if (!ctx) return;

  const defaultPlace = ctx.place;
  const placeAtSide = (): void => {
    // what a corner chosen before has set, and the default place does not
    for (const name of ['right', 'bottom', 'transform']) root.style.removeProperty(name);
    defaultPlace();
  };

  const applySettings = (input: unknown): void => {
    const settings = settingsRecord(input);
    const state = ctx.state;
    const known: string[] = ctx.catalog.WIDGETS.map((widget) => widget[0]);
    state.show = widgetShowList(full, parts, known, settings);
    state.noSpeedo = false;
    state.free = false;
    state.columns = 1;
    state.reversed = false;
    state.rpmComplementary = zoneRpm(settings.rpm_complementary);
    state.rpmYellow = zoneRpm(settings.rpm_yellow);
    state.rpmRed = zoneRpm(settings.rpm_red);
    state.w = 280;
    root.style.setProperty('width', state.w + 'px', 'important');
    // Keep the overlay's own default placement: an unconfigured host mode profile
    // applies no transform, and pinning these to 0 puts every live widget top-left.
    state.x = null;
    state.y = null;
    const { corner } = settings;
    ctx.place = isWidgetCorner(corner) ? () => placeInCorner(root, corner) : placeAtSide;
    state.fps = 'game';
    state.locked = false;
    state.bare = Boolean(settings.bare);
    state.outline = settings.outline === 'off' || settings.outline === 'strong' ? settings.outline : 'normal';
    // the host's own Opacity fades the whole widget; the setting's name is older than Backing's
    const backing = Number(settings.plate);
    state.backing = Number.isFinite(backing) ? Math.min(0.85, Math.max(0, backing)) : 0.15;
    state.opacity = 1;
    themeRef.value = typeof settings.theme === 'string' && THEMES.includes(settings.theme) ? settings.theme : 'ug';
    state.style = {};
    for (const id of known) {
      const list = ctx.catalog.STYLES[id];
      if (!list || !list.length) continue;
      const wanted = full ? settings['style_' + id] : settings.style;
      state.style[id] = list.some((option) => option.id === wanted) ? wanted as string : list[0].id;
    }
    const target = settings.delta_target === 'newest' || settings.delta_target === 'ideal' ? settings.delta_target : 'best';
    deltaHost.setTarget(target, '');
  };

  applySettings(initial);
  ctx.changed();
  if (api && typeof api.on === 'function') {
    api.on('settings', (settings) => {
      applySettings(settings);
      ctx.changed();
    });
  }
}
