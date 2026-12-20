# REG-0033 — Folded menu labels sat slightly above the row centre

- **Status:** fixed
- **Area:** blackbox / menus layout
- **Source:** src/common/ui/panel.css
- **Guard:** test/recorder-panel.test.ts — "folded-section labels sit centred vertically in their row"

## What regressed

The flex summary centred the line box, but the condensed font's glyphs sit above the
middle of that line box. Collapsed headings therefore looked about a pixel higher than
their row and arrow; open headings differed from the arrow too. The summary padding is
now slightly top-heavy while keeping the same total height (closed `5px 0 3px`, open
`5px 0 5px`), and the open arrow transform is compensated to match the text baseline.
