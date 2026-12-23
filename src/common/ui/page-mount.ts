// Where BLACKBOX's windows go on the game page.
//
// The page gives extensions a container (feed-ready's `overlay`, "#ext-overlay", inside the
// stage, so it shows in full screen too) and allows no element with an id directly under
// <html>, <body> or the stage. So everything sits in one plain element without an id. It
// waits in the body until the page names its container, and moves there. The windows only
// need their parent: a menu or the live overlay is added beside the panel.
const OVERLAY_ID = /^[A-Za-z][\w-]{0,63}$/;
// A full screen element that cannot hold children: the panel uses the top layer there.
const ELEMENTS_WITHOUT_CHILDREN = /^(CANVAS|VIDEO|AUDIO|IMG|OBJECT|EMBED|IFRAME|INPUT|TEXTAREA|SELECT)$/;

export class PageMount {
  private element: HTMLElement | null = null;
  private overlayId = '';

  /** The element that holds every window. */
  container(): HTMLElement {
    if (!this.element) {
      this.element = document.createElement('div');
      // no box of its own: the windows inside are placed as if it were not there
      this.element.style.display = 'contents';
      this.goHome();
    }
    return this.element;
  }

  /** The page's answer to the feed request names its container. */
  take(message: { nfsu2?: unknown; overlay?: unknown }): void {
    if (message?.nfsu2 !== 'feed-ready' || typeof message.overlay !== 'string' || !OVERLAY_ID.test(message.overlay)) return;
    this.overlayId = message.overlay;
    if (this.element) this.goHome();
  }

  /** Follows full screen; true when the windows can only show through the top layer (Popover). */
  followFullScreen(): boolean {
    const container = this.container();
    const fullScreen = document.fullscreenElement as HTMLElement | null;
    if (!fullScreen || this.home() !== document.body) {
      this.goHome();
      return Boolean(fullScreen) && !fullScreen!.contains(container);
    }
    if (ELEMENTS_WITHOUT_CHILDREN.test(fullScreen.tagName)) return true;
    if (container.parentElement !== fullScreen) fullScreen.appendChild(container);
    return false;
  }

  private home(): HTMLElement {
    return (this.overlayId && document.getElementById(this.overlayId)) || document.body || document.documentElement;
  }

  private goHome(): void {
    const home = this.home();
    if (!this.element || this.element.parentElement === home) return;
    home.appendChild(this.element);
    // the page's container lets clicks through to the game; the windows need theirs
    this.element.style.pointerEvents = home === document.body ? '' : 'auto';
  }
}

export const pageMount = new PageMount();
