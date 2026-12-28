// Opens the analyzer modal without loading the analyzer in the widget's first
// paint. The modal request stays synchronous (the host checks the click), while
// the heavy analyzer bundle and its report assets arrive in a lazy chunk.
import { widgetApi, type WidgetModalState } from '@nfsu2/common/widget-api';
import type { AnalyzerTakePrepare } from '../../ui/control';

interface AnalyzerHost {
  show(prepare: AnalyzerTakePrepare | null, name: string): void;
  open(prepare: AnalyzerTakePrepare | null, name: string): void;
}

export class LazyWidgetAnalyzerHost {
  private host: AnalyzerHost | null = null;
  private loading: Promise<AnalyzerHost> | null = null;
  private modalOpen = false;
  private pending: { prepare: AnalyzerTakePrepare | null; name: string } | null = null;

  constructor() {
    const api = widgetApi();
    if (api && typeof api.on === 'function') {
      api.on('modal', (payload: unknown) => {
        const state = payload && typeof payload === 'object' ? payload as WidgetModalState : {};
        this.modalOpen = state.open === true;
        if (!this.modalOpen) this.pending = null;
      });
    }
  }

  private load(): Promise<AnalyzerHost> {
    if (this.host) return Promise.resolve(this.host);
    if (!this.loading) {
      this.loading = import('./analyzer-host')
        .then(({ createWidgetAnalyzerHost }) => {
          const host = createWidgetAnalyzerHost();
          this.host = host;
          return host;
        })
        .catch((error: unknown) => {
          this.loading = null;
          throw error;
        });
    }
    return this.loading;
  }

  open(prepare: AnalyzerTakePrepare | null, name: string): void {
    const api = widgetApi();
    if (api && typeof api.openModal === 'function') {
      if (!api.openModal({ title: 'Analyzer' })) return;
    }
    this.modalOpen = true;
    this.pending = { prepare, name };
    this.load().then((host) => {
      const pending = this.pending;
      this.pending = null;
      if (!pending || !this.modalOpen || this.host !== host) return;
      host.show(pending.prepare, pending.name);
    }).catch((error: unknown) => {
      this.pending = null;
      console.error('[nfsu2-blackbox] analyzer:', error);
      if (this.modalOpen) api?.closeModal?.();
    });
  }
}
