#!/usr/bin/env python3
"""Retakes the manual's analyzer pictures from the built analyzer.

    npm run build
    python3 src/user_manual/screenshots.py recording.csv [more recordings, race sheets…]

The recording should be a race of two laps or more made with BLACKBOX 5, with its race
sheet if there is one. A backup of a game save (its name has "-saves-") adds the picture of a
saved car. All of them are only read; do not commit them. Pictures whose section is not
on the screen (no race sheet, say) are left as they are and named at the end. The
recorder's and the overlay's pictures (e-*, et-*, bp-*) are taken by hand in the game.
"""
from __future__ import annotations

import io
import json
import sys
from pathlib import Path
from typing import Callable

from PIL import Image
from playwright.sync_api import Locator, Page, sync_playwright

DOCS = Path(__file__).resolve().parent
REPO = DOCS.parents[1]
MANUAL = REPO / "resources/user_manual"
ANALYZER = REPO / "build/analyzer/index.html"
WIDEST = 1500
SETTINGS = {"skin": 1, "level": "full"}
# on the track map of Head to head (css px)
WHEEL_AT = {"x": 90, "y": 70}
# moved on the tune planner, presses of the left arrow
PLANNED = {"final_drive": 20, "brake_bias": 20}
THEMES = ["ug", "menu", "min", "retro", "digi", "claude"]

# A section of a screen: from its heading to the next one.
SECTION_BOX = """title => {
  const heads = [...document.querySelectorAll('#view h2, #view h3')];
  const index = heads.findIndex((head) => head.textContent.trim().startsWith(title));
  if (index < 0) return null;
  const view = document.querySelector('#view').getBoundingClientRect();
  const top = heads[index].getBoundingClientRect().top;
  // a section also ends at the row that brings hidden ones back
  const ends = [...heads.slice(index + 1), ...document.querySelectorAll('#view .morebar')];
  const next = ends.filter((end) => end.getBoundingClientRect().top > top + 5)
    .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0];
  const bottom = next ? next.getBoundingClientRect().top : view.bottom;
  return { x: view.left, y: top + scrollY - 8, width: view.width, height: bottom - top - 4 };
}"""


class Pictures:
    def __init__(self, page: Page, recordings: int) -> None:
        self.page = page
        self.recordings = recordings
        self.missing: list[str] = []

    def keep(self, name: str, png: bytes) -> None:
        picture = Image.open(io.BytesIO(png)).convert("RGB")
        if picture.width > WIDEST:
            picture = picture.resize((WIDEST, round(picture.height * WIDEST / picture.width)), Image.LANCZOS)
        picture.save(MANUAL / f"images/{name}.jpg", quality=85, optimize=True)

    def screen(self, tab: str) -> None:
        """Opens a screen and waits for it to be drawn."""
        self.page.click(f"#nav [data-tab={tab}]")
        self.page.wait_for_timeout(1800)
        self.page.evaluate("document.querySelector('#toast').hidden = true; scrollTo(0, 0)")

    def window(self, name: str) -> None:
        self.keep(name, self.page.screenshot())

    def element(self, name: str, found: Locator) -> None:
        if not found.count():
            self.missing.append(name)
            return
        found.first.scroll_into_view_if_needed()
        # the whole element without the pinned toolbar over it
        box = found.first.bounding_box()
        scrolled = self.page.evaluate("scrollY")
        if box is None:
            self.missing.append(name)
            return
        self.page.evaluate("scrollTo(0, 0)")
        clip = {"x": box["x"], "y": box["y"] + scrolled, "width": box["width"], "height": box["height"]}
        self.keep(name, self.page.screenshot(full_page=True, clip=clip))

    def section(self, name: str, title: str, tallest: int = 2400) -> None:
        box = self.page.evaluate(SECTION_BOX, title)
        if not box:
            self.missing.append(name)
            return
        box["height"] = min(box["height"], tallest)
        self.keep(name, self.page.screenshot(full_page=True, clip=box))


def overview_and_results(pictures: Pictures) -> None:
    page = pictures.page
    pictures.screen("overview")
    pictures.window("a-overview")
    pictures.element("a-tip", page.locator(".tipcard"))
    page.click("#clearall")
    page.wait_for_timeout(400)
    pictures.keep("a-clear", page.locator("#clearer").screenshot())
    page.keyboard.press("Escape")
    if page.locator("#nav [data-tab=results]").is_visible():
        pictures.screen("results")
        pictures.element("a-results", page.locator("#view .sheet"))
        pictures.section("a-story", "Race story")


def laps_and_comparisons(pictures: Pictures) -> None:
    pictures.screen("versus")
    pictures.window("a-versus")
    # two groups need two recordings
    if pictures.recordings > 1:
        pictures.screen("groups")
        pictures.page.click("[data-auto=file]")
        pictures.page.wait_for_timeout(1500)
        pictures.window("a-groups")
    else:
        pictures.missing.append("a-groups")
    pictures.screen("laps")
    pictures.section("a-grid", "Section by section", 1000)
    pictures.section("a-gamesec", "Sector consistency")


def corners(pictures: Pictures) -> None:
    page = pictures.page
    pictures.screen("corners")
    pictures.window("a-corners")
    ideal = page.locator("[data-ideal]")
    if not ideal.count():
        pictures.missing += ["a-ideal", "a-cpopts"]
        return
    ideal.first.click()
    page.wait_for_timeout(900)
    pictures.element("a-ideal", page.locator(".stage"))
    page.evaluate("document.querySelector('[data-player-option]').closest('details').open = true")
    for option in ["carTags", "rivalDash"]:
        page.click(f"[data-player-option={option}]")
    page.wait_for_timeout(500)
    pictures.element("a-cpopts", page.locator(".stage"))
    for option in ["carTags", "rivalDash"]:
        page.click(f"[data-player-option={option}]")
    page.locator("[data-ideal]").first.click()


def maps_and_replay(pictures: Pictures) -> None:
    page = pictures.page
    pictures.screen("charts")
    pictures.window("a-charts")
    card = page.locator(".mapcard")
    for mode, name in [("surface", "a-map-surf")]:
        button = card.first.locator(f"[data-mm={mode}]")
        if button.count():
            button.click()
            page.wait_for_timeout(400)
            pictures.element(name, card)
        else:
            pictures.missing.append(name)
    pictures.screen("versus")
    card.first.scroll_into_view_if_needed()
    card.first.locator("[data-mapzoom=in]").click()
    # then the wheel, over a part of the picture with road under it
    card.first.locator("canvas").hover(position=WHEEL_AT)
    for _ in range(4):
        page.mouse.wheel(0, -100)
    page.wait_for_timeout(400)
    pictures.element("a-mapzoom", card)
    card.first.locator("[data-mapzoom=fit]").click()
    pictures.screen("replay")
    page.click("#play")
    page.wait_for_timeout(9000)
    page.click("#play")
    pictures.window("a-replay")


def car_and_tune(pictures: Pictures) -> None:
    page = pictures.page
    pictures.screen("driving")
    pictures.window("a-driving")
    pictures.section("a-start", "Start", 1200)
    pictures.section("a-brakes", "Tires and brakes")
    pictures.section("a-balance", "Balance", 1200)
    pictures.screen("tuning")
    pictures.window("a-tuning")
    pictures.element("a-dyno", page.locator(".tunecard"))
    page.evaluate("document.querySelectorAll('.advhow').forEach((how) => { how.open = true })")
    pictures.section("a-setup", "Setup advice", 3000)
    for slider, presses in PLANNED.items():
        page.locator(f"[data-plan={slider}]").first.focus()
        for _ in range(presses):
            page.keyboard.press("ArrowLeft")
    pictures.element("a-planner", page.locator(".planner"))
    pictures.screen("export")
    pictures.window("a-export")


def looks(pictures: Pictures) -> None:
    page = pictures.page
    pictures.screen("settings")
    page.locator("[data-set=declutter]").first.click()
    pictures.screen("laps")
    pictures.window("a-calm")
    pictures.screen("settings")
    page.locator("[data-set=declutter]").first.click()
    for theme in THEMES:
        page.select_option("#themesel", theme)
        pictures.screen("overview")
        pictures.window(f"theme-{theme}")
    page.select_option("#themesel", THEMES[0])


def saved_cars(pictures: Pictures, saves: list[str]) -> None:
    """The save goes in last: it changes what Tuning starts with."""
    page = pictures.page
    page.set_input_files("#file", saves)
    page.wait_for_selector(".savepick")
    page.wait_for_timeout(1500)
    page.evaluate("document.querySelector('#toast').hidden = true")
    pictures.section("a-save", "Your save", 1500)


STEPS: list[Callable[[Pictures], None]] = [overview_and_results, laps_and_comparisons, corners, maps_and_replay, car_and_tune, looks]


def main() -> None:
    saves = [name for name in sys.argv[1:] if "-saves-" in Path(name).name]
    recordings = [name for name in sys.argv[1:] if name not in saves]
    if not recordings or not ANALYZER.exists():
        raise SystemExit(__doc__)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome")
        page = browser.new_page(viewport={"width": 1400, "height": 1000}, device_scale_factor=2)
        problems: list[str] = []
        page.on("pageerror", lambda error: problems.append(str(error)))
        saved = json.dumps(json.dumps(SETTINGS))
        page.add_init_script(f"localStorage.getItem('bbx-settings') || localStorage.setItem('bbx-settings', {saved})")
        page.goto(ANALYZER.as_uri())
        page.set_input_files("#file", recordings)
        page.wait_for_selector("#layout:not([hidden])", timeout=60_000)
        page.wait_for_timeout(1500)
        pictures = Pictures(page, sum("sheet" not in Path(name).stem for name in recordings))
        for step in STEPS:
            step(pictures)
        if saves:
            saved_cars(pictures, saves)
        browser.close()
    print("pictures taken; left as they were:", ", ".join(pictures.missing) or "none")
    if problems:
        raise SystemExit(f"the analyzer reported errors: {problems}")


if __name__ == "__main__":
    main()
