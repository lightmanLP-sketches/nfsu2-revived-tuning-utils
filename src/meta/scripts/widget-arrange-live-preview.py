#!/usr/bin/env python3
"""Assemble the live Arrange overlays UI with the live Widget Playground stage.

    npm run build
    python src/meta/scripts/widget-arrange-live-preview.py [built-widget.zip]

This is the non-invasive two-link integration:

1. Widget Playground (`https://nfsu2.xyz/widgets-playground.html`) supplies the
   fake game stage/backdrop and mounts the built widget sandbox.
2. The live site (`https://nfsu2.xyz/`) is embedded over that fake stage in a
   same-origin iframe, and its own Widgets manager + Arrange overlays editor
   position the live widget.

No site bundle is copied or patched. The embedding browser context only strips
the site's frame-blocking response headers (`frame-ancestors 'none'` and
`X-Frame-Options: deny`) for the nested live page request. The script uses the
site's real DOM controls and prints a JSON report; screenshots are optional.
"""
from __future__ import annotations

import argparse
import json
import zipfile
from pathlib import Path
from typing import Any

from playwright.sync_api import (Browser, BrowserContext, Frame, Page, Route,
                                 sync_playwright)

DEFAULT_WIDGET = "build/blackbox/widget/lightmanlp.nfsu2-blackbox.zip"
PLAYGROUND_URL = "https://nfsu2.xyz/widgets-playground.html"
SITE_URL = "https://nfsu2.xyz/"
DEFAULT_SCREENSHOT_DIR = ".tmp/visuals"

ANCHOR_BUTTONS = {
    "top-left": "TL",
    "top-right": "TR",
    "bottom-left": "BL",
    "bottom-right": "BR",
    "center": "C",
}


def widget_id_from_zip(path: Path) -> str:
    with zipfile.ZipFile(path) as archive:
        data = json.loads(archive.read("widget.json"))
    identifier = data.get("id")
    if not isinstance(identifier, str) or not identifier:
        raise ValueError(f"{path} has no widget id in widget.json")
    return identifier


def strip_embed_headers(route: Route) -> None:
    response = route.fetch()
    headers = dict(response.headers)
    for key in list(headers):
        if key.lower() in (
            "content-security-policy",
            "x-frame-options",
            "content-encoding",
            "content-length",
        ):
            headers.pop(key)
    route.fulfill(status=response.status, headers=headers, body=response.body())


class LiveWidgetAssembly:
    def __init__(
        self,
        browser: Browser,
        widget: Path,
        screenshot_dir: Path | None,
    ) -> None:
        self.browser = browser
        self.widget = widget
        self.widget_id = widget_id_from_zip(widget)
        self.screenshot_dir = screenshot_dir
        self.errors: list[str] = []
        self.context: BrowserContext | None = None
        self.page: Page | None = None
        self.site_frame: Frame | None = None

    def _new_context(self) -> BrowserContext:
        context = self.browser.new_context(viewport={"width": 1440, "height": 900})
        return context

    def _prepare_playground(self) -> None:
        page = self.page
        assert page is not None
        page.goto(PLAYGROUND_URL, wait_until="domcontentloaded", timeout=60_000)
        page.wait_for_timeout(1200)
        page.set_input_files("#pg-file-input", str(self.widget))
        page.wait_for_timeout(2200)
        page.evaluate(
            """() => {
              const layer = document.querySelector('#pg-widget-layer');
              if (layer) for (const frame of layer.querySelectorAll('iframe')) {
                frame.style.visibility = 'hidden';
              }
            }"""
        )

    def _embed_live_site(self) -> Frame:
        page = self.page
        assert page is not None
        stage_rect = page.evaluate(
            """() => {
              const rect = document.querySelector('#pg-stage').getBoundingClientRect();
              return {x: rect.x, y: rect.y, width: rect.width, height: rect.height};
            }"""
        )
        page.evaluate(
            """(rect) => {
              const frame = document.createElement('iframe');
              frame.id = 'site-arrange-frame';
              frame.src = 'https://nfsu2.xyz/';
              Object.assign(frame.style, {
                position: 'fixed',
                left: `${rect.x}px`,
                top: `${rect.y}px`,
                width: `${rect.width}px`,
                height: `${rect.height}px`,
                border: '0',
                zIndex: '50',
                background: 'transparent',
                colorScheme: 'normal',
              });
              document.body.appendChild(frame);
            }""",
            stage_rect,
        )
        site_frame: Frame | None = None
        for _ in range(40):
            for frame in page.frames:
                if frame is not page.main_frame and frame.url.rstrip("/") == "https://nfsu2.xyz":
                    site_frame = frame
                    break
            if site_frame is not None:
                break
            page.wait_for_timeout(250)
        if site_frame is None:
            raise RuntimeError("Live site iframe did not load over the Playground stage")
        site_frame.wait_for_timeout(3500)

        # The headless browser has no WebGPU, so the site's in-game menu cannot
        # open normally. It is a real <dialog> already in the page; opening it
        # programmatically keeps the UI flow (settings -> widgets) intact.
        site_frame.evaluate(
            """() => {
              const menu = document.querySelector('#menu');
              if (menu && !menu.open) menu.showModal();
              document.querySelector('#menu [data-act="settings"]')?.click();
            }"""
        )
        site_frame.wait_for_timeout(300)
        site_frame.evaluate(
            "() => document.querySelector('.menu-row[data-part=\"widgets\"]')?.click()"
        )
        site_frame.wait_for_timeout(500)
        site_frame.locator('input[type=file][accept=".html,.htm,.zip"]').set_input_files(
            str(self.widget)
        )
        site_frame.wait_for_selector(
            f'.widget-item[data-widget-id="{self.widget_id}"]',
            timeout=8_000,
            state='attached',
        )
        site_frame.wait_for_timeout(300)
        self._enable_widget(site_frame)
        site_frame.evaluate(
            "() => document.querySelector('.widget-arrange-btn')?.click()"
        )
        site_frame.wait_for_timeout(1200)
        self._isolate_arrange_surface(site_frame)
        panel = self._wait_for_panel(site_frame, timeout_ms=6_000)
        if panel is None:
            raise RuntimeError('Live widget panel did not mount in the Arrange stage')
        self._install_alignment_adapter(site_frame, panel)
        return site_frame

    def _enable_widget(self, site_frame: Frame) -> None:
        enabled = site_frame.evaluate(
            """(widgetId) => {
              const item = document.querySelector(
                `.widget-item[data-widget-id="${widgetId}"]`
              );
              const toggle = item?.querySelector('input.switch');
              if (toggle && !toggle.checked) toggle.click();
              return !!toggle?.checked;
            }""",
            self.widget_id,
        )
        if enabled:
            return
        try:
            site_frame.wait_for_selector(
                'dialog.widget-confirm-dlg[open]', timeout=3_000, state='attached'
            )
        except Exception:
            pass
        site_frame.evaluate(
            """() => {
              const dialog = document.querySelector('dialog.widget-confirm-dlg[open]');
              const button = [...(dialog?.querySelectorAll('button') ?? [])]
                .find((candidate) => candidate.textContent?.includes('Turn on'));
              button?.click();
            }"""
        )
        site_frame.wait_for_timeout(800)
        if not site_frame.evaluate(
            """(widgetId) => !!document.querySelector(
              `.widget-item[data-widget-id="${widgetId}"] input.switch`
            )?.checked""",
            self.widget_id,
        ):
            raise RuntimeError('Widget enable switch did not turn on')

    def _isolate_arrange_surface(self, site_frame: Frame) -> None:
        site_frame.evaluate(
            """() => {
              const style = document.createElement('style');
              style.id = 'assemble-overrides';
              style.textContent = `
                html, body { background: transparent !important; overflow: hidden !important; }
                #app, #menu, .toast, .notices, dialog:not(.widget-arrange) { display: none !important; }
                #stage { background: transparent !important; }
                #stage > * { visibility: hidden !important; }
                #stage > #widget-layer, #stage > .widget-arrange { visibility: visible !important; }
                #widget-layer { background: transparent !important; }
                .widget-arrange { background: transparent !important; }
              `;
              document.head.appendChild(style);
              const menu = document.querySelector('#menu');
              if (menu?.open) menu.close();
            }"""
        )
        site_frame.wait_for_timeout(500)

    def _install_alignment_adapter(self, site_frame: Frame, panel: dict[str, float]) -> None:
        """Mirror the real Arrange preview geometry onto the widget iframe.

        The live host applies only offsets/scale and treats `anchor` as a scale
        origin, so the widget iframe would stay at the top-left for every anchor.
        This runtime adapter reads the real Arrange box/anchor/scale and places the
        full-stage iframe so the actual widget panel stays anchored under it.
        """
        site_frame.evaluate(
            """(panel) => {
              const stage = document.querySelector('#stage');
              const widgetFrame = document.querySelector('#widget-layer iframe');
              if (!stage || !widgetFrame) throw new Error('Arrange adapter targets missing');
              const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
              const apply = () => {
                const boxes = [...document.querySelectorAll('.wa-box')];
                const box = boxes[0];
                if (!box) return;
                const index = Math.max(0, boxes.indexOf(box));
                const boxStyle = box.style;
                const left = parseFloat(boxStyle.left);
                const top = parseFloat(boxStyle.top);
                const boxWidth = parseFloat(boxStyle.width);
                const boxHeight = parseFloat(boxStyle.height);
                if (![left, top, boxWidth, boxHeight].every(Number.isFinite)) return;
                const stageRect = stage.getBoundingClientRect();
                const stageWidth = stageRect.width;
                const stageHeight = stageRect.height;
                const meta = box.querySelector('.wa-box-meta')?.textContent ?? '';
                const scalePart = meta.split('·').pop()?.trim() ?? '';
                const scale = (Number.parseFloat(scalePart) || 100) / 100;
                const anchor = box.dataset.anchor ?? 'top-left';
                const offsetInset = 16;
                const bottomReserve = 128;
                const stagger = index * 20;
                const baseX = anchor === 'top-right' || anchor === 'bottom-right'
                  ? stageWidth - offsetInset - boxWidth - stagger
                  : anchor === 'center'
                    ? Math.round((stageWidth - boxWidth) / 2) + stagger
                    : offsetInset + stagger;
                const baseY = anchor === 'bottom-left' || anchor === 'bottom-right'
                  ? stageHeight - bottomReserve - boxHeight - stagger
                  : anchor === 'center'
                    ? Math.round((stageHeight - boxHeight) / 2) + stagger
                    : offsetInset + stagger;
                const offsetX = left - baseX;
                const offsetY = top - baseY;
                const panelLeft = panel.left;
                const panelTop = panel.top;
                const panelWidth = panel.width;
                const panelHeight = panel.height;
                let originX = panelLeft;
                let originY = panelTop;
                let targetX = offsetInset + offsetX;
                let targetY = offsetInset + offsetY;
                if (anchor === 'top-right') {
                  originX = panelLeft + panelWidth;
                  targetX = stageWidth - offsetInset + offsetX;
                } else if (anchor === 'bottom-left') {
                  originY = panelTop + panelHeight;
                  targetY = stageHeight - bottomReserve + offsetY;
                } else if (anchor === 'bottom-right') {
                  originX = panelLeft + panelWidth;
                  originY = panelTop + panelHeight;
                  targetX = stageWidth - offsetInset + offsetX;
                  targetY = stageHeight - bottomReserve + offsetY;
                } else if (anchor === 'center') {
                  originX = panelLeft + panelWidth / 2;
                  originY = panelTop + panelHeight / 2;
                  targetX = stageWidth / 2 + offsetX;
                  targetY = stageHeight / 2 + offsetY;
                }
                const translateX = targetX - originX;
                const translateY = targetY - originY;
                widgetFrame.style.transformOrigin = `${originX}px ${originY}px`;
                widgetFrame.style.transform = `translate(${translateX}px, ${translateY}px) scale(${scale})`;
              };
              const container = document.querySelector('.widget-arrange');
              if (!container) throw new Error('Arrange editor root missing');
              const observer = new MutationObserver(apply);
              observer.observe(container, {
                attributes: true,
                subtree: true,
                attributeFilter: ['style', 'data-anchor', 'class'],
              });
              window.__arrangeAdapterApply = apply;
              apply();
            }""",
            panel,
        )
        site_frame.wait_for_timeout(150)

    def _wait_for_panel(
        self, site_frame: Frame, timeout_ms: int = 6_000
    ) -> dict[str, float] | None:
        page = self.page
        assert page is not None
        deadline = timeout_ms // 100
        for _ in range(max(1, deadline)):
            sandbox = self._widget_sandbox(site_frame)
            if sandbox is not None:
                panel = sandbox.evaluate(
                    """() => {
                      const panel = document.getElementById('nfsu2-blackbox');
                      if (!panel) return null;
                      const rect = panel.getBoundingClientRect();
                      return {left: rect.left, top: rect.top, width: rect.width, height: rect.height};
                    }"""
                )
                if panel is not None:
                    return panel
            page.wait_for_timeout(100)
        return None

    def _widget_sandbox(self, site_frame: Frame) -> Frame | None:
        page = self.page
        assert page is not None
        for frame in page.frames:
            if frame is site_frame:
                continue
            if "widget-sandbox.html" not in frame.url:
                continue
            if frame.parent_frame is site_frame:
                return frame
        return None

    def _anchor_state(self, site_frame: Frame, anchor: str) -> dict[str, Any]:
        preview = site_frame.evaluate(
            """(shortLabel) => {
              const button = [...document.querySelectorAll('.wa-anchor-btn')]
                .find((candidate) => candidate.textContent?.trim() === shortLabel);
              button?.click();
              return button ? true : false;
            }""",
            ANCHOR_BUTTONS[anchor],
        )
        site_frame.wait_for_timeout(250)
        preview_state = site_frame.evaluate(
            """(shortLabel) => {
              const button = [...document.querySelectorAll('.wa-anchor-btn')]
                .find((candidate) => candidate.textContent?.trim() === shortLabel);
              const box = document.querySelector('.wa-box');
              const frame = document.querySelector('#widget-layer iframe');
              const frameStyle = frame ? getComputedStyle(frame) : null;
              const frameRect = frame?.getBoundingClientRect() ?? null;
              const boxRect = box?.getBoundingClientRect() ?? null;
              return {
                buttonFound: !!button,
                box: boxRect ? {
                  left: boxRect.left,
                  top: boxRect.top,
                  width: boxRect.width,
                  height: boxRect.height,
                  anchor: box.dataset.anchor ?? null,
                  meta: box.querySelector('.wa-box-meta')?.textContent ?? null,
                } : null,
                widgetIframe: frameRect && frameStyle ? {
                  left: frameRect.left,
                  top: frameRect.top,
                  width: frameRect.width,
                  height: frameRect.height,
                  transform: frameStyle.transform,
                  transformOrigin: frameStyle.transformOrigin,
                } : null,
              };
            }""",
            ANCHOR_BUTTONS[anchor],
        )
        sandbox = self._widget_sandbox(site_frame)
        panel = None
        if sandbox is not None:
            panel = sandbox.evaluate(
                """() => {
                  const panel = document.getElementById('nfsu2-blackbox');
                  if (!panel) return null;
                  const rect = panel.getBoundingClientRect();
                  const style = getComputedStyle(panel);
                  return {
                    left: rect.left,
                    top: rect.top,
                    width: rect.width,
                    height: rect.height,
                    position: style.position,
                  };
                }"""
            )
        return {
            "anchor": anchor,
            "clicked": bool(preview),
            "preview": preview_state,
            "panel": panel,
            "panelOnStage": self._panel_on_stage(site_frame, panel),
        }

    def _panel_on_stage(
        self, site_frame: Frame, panel: dict[str, Any] | None
    ) -> dict[str, float] | None:
        if panel is None:
            return None
        return site_frame.evaluate(
            """(panel) => {
              const frame = document.querySelector('#widget-layer iframe');
              if (!frame) return null;
              const style = getComputedStyle(frame);
              const [originX, originY] = style.transformOrigin.split(' ').map(parseFloat);
              const matrix = new DOMMatrix(style.transform);
              const mapPoint = (x, y) => {
                const point = matrix.transformPoint(
                  new DOMPoint(x - originX, y - originY)
                );
                return [point.x + originX, point.y + originY];
              };
              const [left, top] = mapPoint(panel.left, panel.top);
              const [right, bottom] = mapPoint(
                panel.left + panel.width,
                panel.top + panel.height
              );
              return {
                left,
                top,
                right,
                bottom,
                width: right - left,
                height: bottom - top,
              };
            }""",
            panel,
        )

    def run(self) -> dict[str, Any]:
        self.context = self._new_context()
        self.context.route(
            "https://nfsu2.xyz/",
            lambda route: strip_embed_headers(route)
            if route.request.resource_type == "document"
            and route.request.url == SITE_URL
            else route.continue_(),
        )
        self.page = self.context.new_page()
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self._prepare_playground()
        self.site_frame = self._embed_live_site()

        results: list[dict[str, Any]] = []
        for anchor in ANCHOR_BUTTONS:
            state = self._anchor_state(self.site_frame, anchor)
            results.append(state)
            if self.screenshot_dir is not None:
                self.screenshot_dir.mkdir(parents=True, exist_ok=True)
                self.page.screenshot(
                    path=str(self.screenshot_dir / f"arrange-live-{anchor}.png")
                )

        stage = self.page.evaluate(
            """() => {
              const rect = document.querySelector('#pg-stage').getBoundingClientRect();
              return {
                left: rect.left,
                top: rect.top,
                width: rect.width,
                height: rect.height,
              };
            }"""
        )
        report: dict[str, Any] = {
            "widget": self.widget_id,
            "stage": stage,
            "siteFrame": SITE_URL,
            "playground": PLAYGROUND_URL,
            "anchors": results,
            "errors": self.errors,
        }
        return report


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "widget",
        nargs="?",
        default=DEFAULT_WIDGET,
        help="built widget .zip to upload",
    )
    parser.add_argument(
        "--screenshots",
        nargs="?",
        const=DEFAULT_SCREENSHOT_DIR,
        default=None,
        help=f"write anchor screenshots to this directory (default: {DEFAULT_SCREENSHOT_DIR})",
    )
    args = parser.parse_args()
    widget = Path(args.widget)
    if not widget.is_file():
        raise SystemExit(f"Built widget ZIP not found: {widget} (run npm run build first)")
    screenshot_dir = Path(args.screenshots) if args.screenshots else None

    with sync_playwright() as playwright:
        browser = playwright.firefox.launch(headless=True)
        try:
            report = LiveWidgetAssembly(browser, widget, screenshot_dir).run()
        finally:
            browser.close()
    print(json.dumps(report, ensure_ascii=True, indent=2))


if __name__ == "__main__":
    main()
