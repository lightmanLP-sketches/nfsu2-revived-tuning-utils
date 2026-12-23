// Every setting BLACKBOX remembers, by the tool that owns it. The recorder and the live
// overlay are separate extensions (and userscripts), each with a storage of its own.
export const RECORDER_KEYS = [
  'nfsu2-blackbox-common', 'nfsu2-blackbox-opts', 'nfsu2-blackbox-panel', 'nfsu2-blackbox-view',
  'nfsu2-blackbox-autostop', 'nfsu2-blackbox-hello', 'nfsu2-blackbox-skip-version',
  'nfsu2-blackbox-delta-save', 'nfsu2-blackbox-best',
  'nfsu2-blackbox-sizecheck', 'nfsu2-blackbox-sizecheck-dev',
  // the analyzer when it runs inside the page (userscript)
  'bbx-settings',
] as const;

export const LIVE_KEYS = [
  'nfsu2-blackbox-live', 'nfsu2-blackbox-braking', 'nfsu2-blackbox-live-presets',
  'nfsu2-blackbox-dev', 'nfsu2-blackbox-dev-text-all',
] as const;
