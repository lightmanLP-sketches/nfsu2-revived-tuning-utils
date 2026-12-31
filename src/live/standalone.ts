// Minimal host for the live overlay when the recorder is not installed: a small fixed
// control with a Live toggle and an always-visible settings button.
export const STANDALONE_HOST_ID = 'nfsu2-live-host';
export const STANDALONE_FEED_RELAY = 'nfsu2-blackbox-feed';

export interface StandaloneLiveHost {
  panel: HTMLDivElement;
  button: HTMLButtonElement;
}

export function createStandaloneLiveHost(): StandaloneLiveHost {
  let panel = document.getElementById(STANDALONE_HOST_ID) as HTMLDivElement | null;
  if (!panel) {
    panel = document.createElement('div');
    panel.id = STANDALONE_HOST_ID;
    panel.className = 'bxl-host';
    panel.innerHTML = '<button type="button" class="bx-livebtn"><span translate="no">Live</span></button>';
    document.body.appendChild(panel);
  }
  let button = panel.querySelector<HTMLButtonElement>('.bx-livebtn');
  if (!button) {
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'bx-livebtn';
    button.innerHTML = '<span translate="no">Live</span>';
    panel.appendChild(button);
  }
  return { panel, button };
}
