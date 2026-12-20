// Synchronous page-level API bridge shared by Blackbox and the separately
// installed live telemetry module. Calls go through DOM CustomEvents carrying
// JSON strings when the two modules live in different content-script worlds.
type ServiceHandler = (payload: any, client: string) => any;

interface BridgeRequest {
  client: string;
  id: string;
  service: string;
  method: string;
  payload: unknown;
}

interface BridgeResponse {
  id: string;
  value?: unknown;
  error?: string;
}

interface ServiceMountPayload {
  selector: string;
  options?: unknown;
}

const REQUEST_EVENT = 'SLPTuningUtils_NFSU2ApiRequest';
const RESPONSE_EVENT = 'SLPTuningUtils_NFSU2ApiResponse';
const NOTIFY_EVENT = 'SLPTuningUtils_NFSU2ApiNotify';
const MENU_EVENT = 'SLPTuningUtils_NFSU2ApiMenu';

function eventsAvailable(): boolean {
  return typeof document !== 'undefined'
    && typeof document.addEventListener === 'function'
    && typeof CustomEvent === 'function';
}

function parseJson<T>(value: unknown): T | null {
  if (typeof value !== 'string') return null;
  try {
    return JSON.parse(value) as T;
  } catch (_) {
    return null;
  }
}

export class PageBridge {
  private readonly clientId = 'client-' + Math.random().toString(36).slice(2);
  private requestSequence = 0;
  private mountSequence = 0;
  private readonly services = new Map<string, Record<string, ServiceHandler>>();
  private readonly routePoints = new Map<string, any[]>();

  private request<T = any>(service: string, method: string, payload: unknown): T {
    if (!eventsAvailable()) throw new Error('page bridge unavailable');
    const id = `${this.clientId}:${++this.requestSequence}`;
    let response: BridgeResponse | null = null;
    const onResponse = (event: Event): void => {
      const message = parseJson<BridgeResponse>((event as CustomEvent).detail);
      if (message && message.id === id) response = message;
    };
    document.addEventListener(RESPONSE_EVENT, onResponse);
    try {
      const request: BridgeRequest = { client: this.clientId, id, service, method, payload };
      document.dispatchEvent(new CustomEvent(REQUEST_EVENT, { detail: JSON.stringify(request) }));
    } finally {
      document.removeEventListener(RESPONSE_EVENT, onResponse);
    }
    if (!response) throw new Error(`page service unavailable: ${service}.${method}`);
    if (response.error) throw new Error(response.error);
    return response.value as T;
  }

  publishService(service: string, handlers: Record<string, ServiceHandler>): void {
    if (!eventsAvailable() || this.services.has(service)) return;
    this.services.set(service, handlers);
    document.addEventListener(REQUEST_EVENT, (event) => {
      const message = parseJson<BridgeRequest>((event as CustomEvent).detail);
      if (!message || message.service !== service) return;
      const handler = handlers[message.method];
      let response: BridgeResponse;
      if (!handler) response = { id: message.id, error: `unknown method: ${service}.${message.method}` };
      else {
        try {
          response = { id: message.id, value: handler(message.payload || {}, message.client) };
        } catch (error) {
          response = { id: message.id, error: String(error instanceof Error ? error.message : error) };
        }
      }
      document.dispatchEvent(new CustomEvent(RESPONSE_EVENT, { detail: JSON.stringify(response) }));
    });
  }

  notifyCommon(): void {
    if (!eventsAvailable()) return;
    try {
      document.dispatchEvent(new CustomEvent(NOTIFY_EVENT, { detail: JSON.stringify({ service: 'common' }) }));
    } catch (_) {
      // No remote listeners.
    }
  }

  private remoteCommonApi(): any {
    return {
      get: (key: string) => {
        try { return this.request('common', 'get', { key }); } catch (_) { return undefined; }
      },
      base: (part: string) => {
        try { return this.request('common', 'base', { part }); } catch (_) { return 'ug'; }
      },
      liveLook: () => {
        try { return this.request('common', 'liveLook', {}); } catch (_) { return null; }
      },
      refresh: () => {
        try { this.request('common', 'refresh', {}); } catch (_) { /* unavailable */ }
      },
      restyle: () => {
        try { this.request('common', 'restyle', {}); } catch (_) { /* unavailable */ }
      },
      on: (handler: () => void) => {
        document.addEventListener(NOTIFY_EVENT, (event) => {
          const detail = parseJson<{ service?: string }>((event as CustomEvent).detail);
          if (detail && detail.service === 'common') handler();
        });
      },
      mount: (container: Element, options: unknown, onMounted: () => void) => {
        const id = `m${++this.mountSequence}`;
        const selector = `[data-bxl-mount="${id}"]`;
        container.setAttribute('data-bxl-mount', id);
        document.addEventListener(MENU_EVENT, (event) => {
          if ((event as CustomEvent).detail === selector) onMounted();
        });
        try {
          this.request('common', 'mount', { selector, options });
        } catch (_) {
          // Blackbox settings are unavailable.
        }
      },
    };
  }

  commonApi(): any {
    return (window as any).SLPTuningUtils_NFSU2Common || this.remoteCommonApi();
  }

  themeApi(): any {
    if ((window as any).SLPTuningUtils_NFSU2Theme) return (window as any).SLPTuningUtils_NFSU2Theme;
    return {
      refresh: () => {
        try { this.request('theme', 'refresh', {}); } catch (_) { /* unavailable */ }
      },
    };
  }

  deltaApi(): any {
    if ((window as any).SLPTuningUtils_NFSU2Delta) return (window as any).SLPTuningUtils_NFSU2Delta;
    return {
      read: () => {
        let data: any;
        try { data = this.request('delta', 'read', {}); } catch (_) { return { status: 'idle' }; }
        if (!data || !data.on) return data || { status: 'idle' };
        const route = data.on.route;
        if (Array.isArray(data.on.pts)) {
          if (route) this.cacheRoute(route, data.on.pts);
          return data;
        }
        if (route && this.routePoints.has(route)) data.on.pts = this.routePoints.get(route);
        else if (route) {
          try {
            const pts = this.request('delta', 'points', { route });
            if (Array.isArray(pts)) {
              this.cacheRoute(route, pts);
              data.on.pts = pts;
            } else data.on.pts = [];
          } catch (_) { data.on.pts = []; }
        } else data.on.pts = [];
        return data;
      },
    };
  }

  private cacheRoute(route: string, pts: any[]): void {
    if (!this.routePoints.has(route) && this.routePoints.size >= 16) {
      const oldest = this.routePoints.keys().next().value;
      if (oldest !== undefined) this.routePoints.delete(oldest);
    }
    this.routePoints.set(route, pts);
  }

  menuEvent(selector: string): void {
    if (!eventsAvailable()) return;
    document.dispatchEvent(new CustomEvent(MENU_EVENT, { detail: selector }));
  }

  mountRequest(payload: ServiceMountPayload): boolean {
    const container = document.querySelector(payload.selector);
    if (!container) return false;
    this.menuEvent(payload.selector);
    return true;
  }
}

export const pageBridge = new PageBridge();
