// Panel extras: drag the BLACKBOX window by its title bar, or minimize it.
// Recording is not touched. Only the window position and state are remembered.
const STORAGE_KEY = 'nfsu2-blackbox-panel';
const MINIMIZE_LABEL = { open: '–', closed: '+' } as const;
// Fullscreen elements live in the browser's top layer, where no z-index reaches.
// The panel moves inside such an element; elements without children use Popover.
const ELEMENTS_WITHOUT_CHILDREN = /^(CANVAS|VIDEO|AUDIO|IMG|OBJECT|EMBED|IFRAME|INPUT|TEXTAREA|SELECT)$/;

interface PanelGeometry {
  x?: number;
  y?: number;
  min?: boolean;
}

export class PanelDragController {
  private readonly panel: HTMLElement;
  private readonly titleBar: HTMLElement;
  private readonly minimizeButton: HTMLButtonElement;
  private state: PanelGeometry = {};
  private usingPopover = false;
  private dragOrigin: { offsetX: number; offsetY: number } | null = null;

  constructor(panel: HTMLElement, titleBar: HTMLElement) {
    this.panel = panel;
    this.titleBar = titleBar;
    this.minimizeButton = this.createMinimizeButton();
    try { this.state = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch (_) { this.state = {}; }
    this.bindEvents();
  }

  private createMinimizeButton(): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'bx-min-btn';
    button.tabIndex = -1;
    this.titleBar.appendChild(button);
    return button;
  }

  private saveState(): void {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state)); } catch (_) { /* session only */ }
  }

  private setImportantStyle(element: HTMLElement, property: string, value: string): void {
    element.style.setProperty(property, value, 'important');
  }

  private place(left: number, top: number): void {
    const size = this.panel.getBoundingClientRect();
    const maxLeft = Math.max(0, window.innerWidth - size.width);
    const maxTop = Math.max(0, window.innerHeight - size.height);
    this.setImportantStyle(this.panel, 'transform-origin', 'top left');
    this.setImportantStyle(this.panel, 'left', Math.min(Math.max(0, left), maxLeft) + 'px');
    this.setImportantStyle(this.panel, 'top', Math.min(Math.max(0, top), maxTop) + 'px');
    this.setImportantStyle(this.panel, 'right', 'auto');
    this.setImportantStyle(this.panel, 'bottom', 'auto');
  }

  private disablePopover(): void {
    if (!this.usingPopover) return;
    this.usingPopover = false;
    try { this.panel.hidePopover(); } catch (_) { /* already closed */ }
    this.panel.removeAttribute('popover');
  }

  private enablePopover(): void {
    this.usingPopover = true;
    this.panel.setAttribute('popover', 'manual');
    try {
      this.panel.showPopover();
    } catch (_) {
      // A closed [popover] is display:none: never leave the panel like that.
      this.usingPopover = false;
      this.panel.removeAttribute('popover');
    }
  }

  private followFullscreenHost(): void {
    const fullscreenElement = document.fullscreenElement as HTMLElement | null;
    if (!fullscreenElement) {
      this.disablePopover();
      if (this.panel.parentElement !== document.body) document.body.appendChild(this.panel);
    } else if (ELEMENTS_WITHOUT_CHILDREN.test(fullscreenElement.tagName)) {
      if (typeof this.panel.showPopover !== 'function') return;
      this.disablePopover();
      this.enablePopover();
    } else {
      this.disablePopover();
      if (this.panel.parentElement !== fullscreenElement) fullscreenElement.appendChild(this.panel);
    }
    if (typeof this.state.x === 'number') this.place(this.state.x, this.state.y!);
  }

  private setMinimized(minimized: boolean): void {
    this.panel.classList.toggle('bx-min', minimized);
    this.minimizeButton.textContent = minimized ? MINIMIZE_LABEL.closed : MINIMIZE_LABEL.open;
    this.minimizeButton.title = minimized ? 'Restore' : 'Minimize';
    if (typeof this.state.x === 'number') this.place(this.state.x, this.state.y!);
  }

  private finishDrag(): void {
    if (!this.dragOrigin) return;
    this.dragOrigin = null;
    const bounds = this.panel.getBoundingClientRect();
    this.state.x = bounds.left;
    this.state.y = bounds.top;
    this.saveState();
  }

  private bindEvents(): void {
    this.minimizeButton.addEventListener('mousedown', (event) => event.preventDefault());
    this.minimizeButton.addEventListener('click', () => {
      this.state.min = !this.panel.classList.contains('bx-min');
      this.setMinimized(Boolean(this.state.min));
      this.saveState();
    });

    this.titleBar.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || (event.target as HTMLElement).closest('button')) return;
      const bounds = this.panel.getBoundingClientRect();
      this.dragOrigin = { offsetX: event.clientX - bounds.left, offsetY: event.clientY - bounds.top };
      this.titleBar.setPointerCapture(event.pointerId);
      event.preventDefault();
      event.stopPropagation();
    });
    this.titleBar.addEventListener('pointermove', (event) => {
      if (!this.dragOrigin) return;
      this.place(event.clientX - this.dragOrigin.offsetX, event.clientY - this.dragOrigin.offsetY);
    });
    this.titleBar.addEventListener('pointerup', () => this.finishDrag());
    this.titleBar.addEventListener('pointercancel', () => this.finishDrag());

    window.addEventListener('resize', () => {
      if (typeof this.state.x === 'number') this.place(this.state.x, this.state.y!);
    });
    this.panel.addEventListener('bx-refit', () => {
      if (typeof this.state.x === 'number') this.place(this.state.x, this.state.y!);
    });
    this.panel.addEventListener('bx-home', () => {
      delete this.state.x;
      delete this.state.y;
      ['left', 'top', 'right', 'bottom'].forEach((name) => this.panel.style.removeProperty(name));
      this.setImportantStyle(this.panel, 'transform-origin', 'top right');
      this.saveState();
    });

    document.addEventListener('fullscreenchange', () => this.followFullscreenHost());
    this.followFullscreenHost();
    this.setMinimized(Boolean(this.state.min));
  }
}

export function installBlackboxPanelDrag(): void {
  const panel = document.getElementById('nfsu2-blackbox') as HTMLElement | null;
  const titleBar = panel && panel.querySelector<HTMLElement>('.bx-head');
  if (!panel || !titleBar || titleBar.querySelector('.bx-min-btn')) return;
  new PanelDragController(panel, titleBar);
}
