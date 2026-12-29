// Minimal host API the widget sandbox exposes on window.nfsu2Widget.
// Kept in one place so Blackbox and live widget targets share the same contract.
export interface WidgetModalState {
  open?: boolean;
  [key: string]: unknown;
}

export interface WidgetApi {
  settings?: Record<string, unknown>;
  /** the site's language; 'lang' tells of a change */
  lang?: string;
  on(event: string, handler: (payload: unknown) => void): void;
  exportFile?(fileName: string, downloadName: string, mime: string, data: string | Uint8Array): void;
  openModal?(options: { title: string }): boolean;
  closeModal?(): boolean;
  refreshInteractive?(): void;
  /** marks an element as clickable and keeps following its size, which the attribute alone does not */
  observeInteractive?(element: HTMLElement): void;
  releaseFocus?(): void;
}

export function widgetApi(): WidgetApi | undefined {
  const host = window as unknown as { nfsu2Widget?: WidgetApi };
  return host.nfsu2Widget;
}
