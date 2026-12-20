// The analyzer was written to own its own page, so it talks to `document`. This
// proxy gives it the parts it needs from inside the shadow root, while leaving
// the few things that must stay real (downloads, adopted stylesheets) alone.
//
// Its event listeners are the exception. A listener on the real document only
// ever sees the shadow host as the event target (the browser retargets events
// leaving a shadow tree), so every delegated handler - tabs, selects,
// checkboxes, keys - saw the host div instead of the element that was clicked.
// Listening on the shadow root instead keeps the real target. `listeners` is
// the session's cleanup list.
export class ShadowDocument {
  constructor(
    private readonly root: ShadowRoot,
    private readonly listeners: any[][],
  ) {}

  create(): Document {
    const real = document;
    const host = this.root.host;
    const root = this.root;
    const listeners = this.listeners;
    const local: any = {
      getElementById: (id: string) => root.getElementById(id),
      querySelector: (selector: string) => root.querySelector(selector),
      querySelectorAll: (selector: string) => root.querySelectorAll(selector),
      addEventListener(type: string, fn: any, options?: any) {
        root.addEventListener(type, fn, options);
        listeners.push([root, type, fn, options]);
      },
      removeEventListener(type: string, fn: any, options?: any) {
        root.removeEventListener(type, fn, options);
      },
      get activeElement() {
        return root.activeElement || real.activeElement;
      },
      // :root became :host in the stylesheet, so theme variables belong on the host.
      get documentElement() {
        return host;
      },
    };
    // Everything not listed above (cookies, fonts, head, body, createElement and
    // friends) still behaves like the real document, so a new analyzer feature
    // reaches the site document instead of failing with "not a function".
    return new Proxy(local, {
      get(target, property) {
        if (property in target) return Reflect.get(target, property);
        const value = Reflect.get(real, property, real);
        return typeof value === 'function' ? value.bind(real) : value;
      },
      has: (target, property) => property in target || property in real,
    }) as Document;
  }
}
