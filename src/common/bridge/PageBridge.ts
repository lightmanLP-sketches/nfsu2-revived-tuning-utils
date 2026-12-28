// Synchronous page-level API bridge shared by Blackbox and the separately
// installed live telemetry module. Calls go through DOM CustomEvents carrying
// JSON strings when the two modules live in different content-script worlds.
export type ServiceHandler = (payload: Record<string, unknown>, client: string) => unknown;

export interface CommonApi {
  get<T = unknown>(key: string): T;
  base(part: string): string;
  liveLook(): unknown;
  refresh(): void;
  restyle(): void;
  on(handler: () => void): void;
  mount(container: Element, options: unknown, onMounted: () => void): void;
}

export interface ThemeApi {
  refresh(): void;
}

interface DeltaPointState {
  route?: string;
  pts?: number[][];
  i?: number;
  f?: number;
  step?: number;
  speed?: number;
}

export interface DeltaState {
  status: 'idle' | 'learning' | 'ok' | 'off' | 'roam';
  disabled?: boolean;
  delta?: number;
  time?: number;
  best?: number | null;
  tag?: string;
  mode?: string;
  saved?: number;
  roam?: boolean;
  flash?: unknown;
  stretch?: unknown;
  on?: DeltaPointState;
}

export interface DeltaApi {
  read(): DeltaState;
}

export interface DeltaRouteSelector {
  route?: string;
}

/** Typed page-service contract published by the shared delta runtime. */
export interface DeltaServiceHandlers {
  available(): boolean;
  read(): DeltaState;
  points(payload: DeltaRouteSelector): number[][] | null;
}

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
  } catch {
    return null;
  }
}

export class PageBridge {
  private readonly clientId = 'client-' + Math.random().toString(36).slice(2);
  private requestSequence = 0;
  private mountSequence = 0;
  private readonly services = new Map<string, Record<string, ServiceHandler>>();
  private readonly routePoints = new Map<string, number[][]>();

  /** Calls a service published by another script on the page. */
  request<T = unknown>(service: string, method: string, payload: unknown = {}): T {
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

  private publishHandlers(service: string, handlers: Record<string, ServiceHandler>): void {
    if (!eventsAvailable() || this.services.has(service)) return;
    this.services.set(service, handlers);
    document.addEventListener(REQUEST_EVENT, (event) => {
      const message = parseJson<BridgeRequest>((event as CustomEvent).detail);
      if (!message || message.service !== service) return;
      const handler = handlers[message.method];
      let response: BridgeResponse;
      if (!handler) {
        response = { id: message.id, error: `unknown method: ${service}.${message.method}` };
      } else {
        try {
          const payload = message.payload && typeof message.payload === 'object'
            ? message.payload as Record<string, unknown>
            : {};
          response = { id: message.id, value: handler(payload, message.client) };
        } catch (error) {
          response = { id: message.id, error: String(error instanceof Error ? error.message : error) };
        }
      }
      document.dispatchEvent(new CustomEvent(RESPONSE_EVENT, { detail: JSON.stringify(response) }));
    });
  }

  publishService(service: string, handlers: Record<string, ServiceHandler>): void {
    this.publishHandlers(service, handlers);
  }

  publishDeltaService(handlers: DeltaServiceHandlers): void {
    this.publishHandlers('delta', {
      available: () => handlers.available(),
      read: () => handlers.read(),
      points: (payload) => handlers.points({
        route: typeof payload.route === 'string' ? payload.route : undefined,
      }),
    });
  }

  notifyCommon(): void {
    if (!eventsAvailable()) return;
    try {
      document.dispatchEvent(new CustomEvent(NOTIFY_EVENT, { detail: JSON.stringify({ service: 'common' }) }));
    } catch {
      // No remote listeners.
    }
  }

  private remoteCommonApi(): CommonApi {
    return {
      get: <T = unknown>(key: string): T => {
        try { return this.request<T>('common', 'get', { key }); } catch { return undefined as T; }
      },
      base: (part: string): string => {
        try { return this.request<string>('common', 'base', { part }); } catch { return 'ug'; }
      },
      liveLook: () => {
        try { return this.request('common', 'liveLook', {}); } catch { return null; }
      },
      refresh: () => {
        try { this.request('common', 'refresh', {}); } catch { /* unavailable */ }
      },
      restyle: () => {
        try { this.request('common', 'restyle', {}); } catch { /* unavailable */ }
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
        } catch {
          // Blackbox settings are unavailable.
        }
      },
    };
  }

  commonApi(): CommonApi {
    return window.SLPTuningUtils_NFSU2Common as CommonApi | undefined || this.remoteCommonApi();
  }

  themeApi(): ThemeApi {
    const local = window.SLPTuningUtils_NFSU2Theme as ThemeApi | undefined;
    if (local) return local;
    return {
      refresh: () => {
        try { this.request('theme', 'refresh', {}); } catch { /* unavailable */ }
      },
    };
  }

  deltaAvailable(): boolean {
    if (typeof window !== 'undefined' && window.SLPTuningUtils_NFSU2Delta) return true;
    try {
      this.request('delta', 'available', {});
      return true;
    } catch {
      return false;
    }
  }

  deltaApi(): DeltaApi {
    const local = window.SLPTuningUtils_NFSU2Delta as DeltaApi | undefined;
    if (local) return local;
    return {
      read: () => {
        let state: DeltaState;
        try {
          state = this.request<DeltaState>('delta', 'read', {});
        } catch {
          return { status: 'idle' };
        }
        if (!state || !state.on) return state || { status: 'idle' };
        const route = state.on.route;
        if (Array.isArray(state.on.pts)) {
          if (route) this.cacheRoute(route, state.on.pts);
          return state;
        }
        if (route && this.routePoints.has(route)) {
          state.on.pts = this.routePoints.get(route);
        } else if (route) {
          try {
            const points = this.request<number[][]>('delta', 'points', { route });
            if (Array.isArray(points)) {
              this.cacheRoute(route, points);
              state.on.pts = points;
            } else {
              state.on.pts = [];
            }
          } catch {
            state.on.pts = [];
          }
        } else {
          state.on.pts = [];
        }
        return state;
      },
    };
  }

  private cacheRoute(route: string, points: number[][]): void {
    if (!this.routePoints.has(route) && this.routePoints.size >= 16) {
      const oldest = this.routePoints.keys().next().value;
      if (oldest !== undefined) this.routePoints.delete(oldest);
    }
    this.routePoints.set(route, points);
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
