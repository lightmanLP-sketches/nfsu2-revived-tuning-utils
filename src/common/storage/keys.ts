// Every setting the tools remember. The recorder and the live overlay are separate
// extensions (and userscripts), but they share one storage: the recorder owns it
// and the live overlay reaches it through the page bridge. Keys are never split by
// site or game version; a record that needs scoping carries that flag itself.
export const RECORDER_KEYS = [
  'nfsu2-blackbox-common', 'nfsu2-blackbox-opts', 'nfsu2-blackbox-panel', 'nfsu2-blackbox-view',
  'nfsu2-blackbox-autostop', 'nfsu2-blackbox-hello', 'nfsu2-blackbox-skip-version',
  'nfsu2-blackbox-delta-save', 'nfsu2-blackbox-best',
  'nfsu2-blackbox-sizecheck', 'nfsu2-blackbox-sizecheck-dev',
  // the analyzer when it runs inside the shared storage
  'bbx-settings',
] as const;

export const LIVE_KEYS = [
  'nfsu2-blackbox-live', 'nfsu2-blackbox-braking', 'nfsu2-blackbox-live-presets',
  'nfsu2-blackbox-dev', 'nfsu2-blackbox-dev-text-all',
] as const;

export const SETTINGS_KEYS = [...RECORDER_KEYS, ...LIVE_KEYS] as const;
