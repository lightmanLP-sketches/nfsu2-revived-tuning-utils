// Compatibility facade over the page-level service bridge. Other modules
// import these functions; the state lives in one PageBridge instance.
import {
  pageBridge,
  type CommonApi,
  type DeltaApi,
  type ServiceHandler,
  type ThemeApi,
} from './bridge/PageBridge';

export function publishService(service: string, handlers: Record<string, ServiceHandler>): void {
  pageBridge.publishService(service, handlers);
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

export function takeHeldLiveSettings(): Record<string, string> {
  return pageBridge.takeHeldLiveSettings();
}

export function readLiveSettings(): Record<string, string> | null {
  return pageBridge.readLiveSettings();
}

export function writeLiveSettings(values: Record<string, string | null>): boolean {
  return pageBridge.writeLiveSettings(values);
}

export function menuEvent(selector: string): void {
  pageBridge.menuEvent(selector);
}
