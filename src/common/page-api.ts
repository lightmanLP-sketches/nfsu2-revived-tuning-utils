// Compatibility facade over the page-level service bridge. Other modules
// import these functions; the state lives in one PageBridge instance.
import {
  pageBridge,
  type CommonApi,
  type DeltaApi,
  type DeltaServiceHandlers,
  type ServiceHandler,
  type ThemeApi,
} from './bridge/PageBridge';

export function publishService(service: string, handlers: Record<string, ServiceHandler>): void {
  pageBridge.publishService(service, handlers);
}

export function publishDeltaService(handlers: DeltaServiceHandlers): void {
  pageBridge.publishDeltaService(handlers);
}

export function notifyCommon(): void {
  pageBridge.notifyCommon();
}

export function commonApi(): CommonApi {
  return pageBridge.commonApi();
}

export function themeApi(): ThemeApi {
  return pageBridge.themeApi();
}

export function deltaApi(): DeltaApi {
  return pageBridge.deltaApi();
}

export function deltaAvailable(): boolean {
  return pageBridge.deltaAvailable();
}

export function menuEvent(selector: string): void {
  pageBridge.menuEvent(selector);
}
