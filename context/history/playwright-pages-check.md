# Playwright pages check (todo #19)

- Date: 2026-12-24
- Browser: Python Playwright + installed Firefox (headless), local HTTP server over `build/`, no browser downloads.
- Build: fresh `npm run build` after analyzer brake-torque and v4 changes.

## Checked

- Landing (`build/landing/index.html`): title and hero loaded, `document.readyState === complete`, no page errors.
- Converter (`build/converter/index.html`): uploaded `dataset/tests/blackbox.csv`, detected as `v2-blackbox-csv` (1308 samples, 112 columns), converted to `site-csv` (834.3 kB) and produced the download link; no page errors.
- Analyzer (`build/analyzer/index.html`): waited for storage boot (`#loading` hidden), uploaded `dataset/tests/blackbox.csv`, overview rendered 1 run/route, all 13 tabs present; opened `DRIVING & CAR` screen without errors; no `pageerror`/`console.error`.

## Notes

- The standalone analyzer boots its IndexedDB storage before accepting files; automation must wait for the loading veil to clear.
- The test take has no v4 per-wheel columns, so `Tires and brakes` is hidden for it; the brake-torque chart/table behavior is covered by `analyzer-brakes.test.ts`.
