// Compatibility facade over the page-level service bridge. Other modules
// import these functions; the state lives in one PageBridge instance.
import { pageBridge } from './bridge/PageBridge';

export function publishService(service: string, handlers: Record<string, (payload: any, client: string) => any>): void {
  pageBridge.publishService(service, handlers);
}

export function notifyCommon(): void {
  pageBridge.notifyCommon();
}

export function commonApi(): any {
  return pageBridge.commonApi();
}

export function themeApi(): any {
  return pageBridge.themeApi();
}

export function deltaApi(): any {
  return pageBridge.deltaApi();
}

export function menuEvent(selector: string): void {
  pageBridge.menuEvent(selector);
}
