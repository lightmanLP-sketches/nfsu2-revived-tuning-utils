#!/usr/bin/env python3
"""Builds the feature manual: chapters/*.html -> one page -> a PDF with bookmarks,
and next to it the same manual as one HTML file in every language of the tools.

    python3 src/user_manual/build.py [output.pdf]

The HTML file holds its pictures and fonts. Its translations are
src/user_manual/locales/<code>.json (English text -> translation); texts that come from the
analyzer's help are looked up in src/locales. What has no translation stays English.

Needs Node (npm install done), Python 3.14+, the `user-manual` dependency group
from `pyproject.toml`, Git LFS fonts and an installed Chrome/Chromium.
See README.md.
"""
from __future__ import annotations

import base64
import html
import json
import mimetypes
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import pypdf
from playwright.sync_api import Page, sync_playwright

DOCS = Path(__file__).resolve().parent
REPO = DOCS.parents[1]
MANUAL = REPO / "resources/user_manual"
PROJECT = json.loads((REPO / "project.json").read_text("utf-8"))
AUTHOR_NAMES = [author["name"] for author in PROJECT["authors"]]


def _join_credits(parts: list[str], markup: bool = False) -> str:
    def part(name: str) -> str:
        return f"<b>{html.escape(name)}</b>" if markup else html.escape(name)
    if len(parts) <= 2:
        return " & ".join(part(name) for name in parts)
    return ", ".join(part(name) for name in parts[:-1]) + " & " + part(parts[-1])


AUTHORS = _join_credits(AUTHOR_NAMES)
AUTHORS_HTML = _join_credits(AUTHOR_NAMES, markup=True)
CREDITS_NAMES_HTML = "".join(
    f'<div><b>{html.escape(author["name"])}</b><span>{html.escape(author["role"])}</span></div>'
    for author in PROJECT["authors"]
)
LFS_POINTER = b"version https://git-lfs"

# Help patterns written for headings that only make sense inside the app.
NOT_A_NAME = re.compile(r"[\[\]|+→(\\]")


def blackbox_version() -> str:
    return json.loads((REPO / "src/blackbox/package.json").read_text("utf-8"))["version"]


def manual_version() -> str:
    return str(PROJECT.get("majorVersion") or blackbox_version().split(".")[0])


def render_commit() -> str | None:
    sha = os.environ.get("GITHUB_SHA", "").strip()
    if not re.fullmatch(r"[0-9a-fA-F]{7,40}", sha):
        try:
            sha = subprocess.run(
                ["git", "-C", str(REPO), "rev-parse", "HEAD"],
                check=True, capture_output=True, text=True,
            ).stdout.strip()
        except (OSError, subprocess.CalledProcessError):
            return None
    return sha[:7] if re.fullmatch(r"[0-9a-fA-F]{7,40}", sha) else None


def help_texts() -> dict:
    run = subprocess.run(["node", str(DOCS / "help-texts.mjs")], cwd=REPO, check=True, capture_output=True, text=True)
    return json.loads(run.stdout)


def is_name(name: str) -> bool:
    return len(name) > 2 and not NOT_A_NAME.search(name)


def by_name(rows: list[list[str]]) -> list[list[str]]:
    unique = {row[0]: row for row in rows if is_name(row[0])}
    return sorted(unique.values(), key=lambda row: row[0].lower())


def _text(value: str) -> str:
    """A text beside another one in the same place: in its own tag, so each is translated on its own."""
    return f"<span>{html.escape(value)}</span>"


def screen_lead(what: str, _change: str, why: str) -> str:
    return f'<p class="lead">{_text(what)} <i>{html.escape(why)}</i></p>'


def measures_list(measures: list[list[str]]) -> str:
    entries = "".join(f"<div><dt>{html.escape(name)}</dt><dd>{html.escape(text)}</dd></div>" for name, text in by_name(measures))
    return f'<dl class="gl">{entries}</dl>'


def sections_table(sections: list[list[str]]) -> str:
    rows = ""
    for name, what, change, why in by_name(sections):
        how = "" if change == "—" else f" <i>{html.escape(change)}</i>"
        rows += f"<tr><td><b>{html.escape(name)}</b></td><td>{_text(what)}{how}</td><td>{html.escape(why)}</td></tr>"
    head = "<tr><th>Section</th><th>What it shows and how to change it</th><th>Why it helps</th></tr>"
    return f'<table class="gloss small">{head}{rows}</table>'


def manual_page(version: str, texts: dict) -> str:
    """All chapters as one HTML page, with the {{…}} places filled in."""
    page = "\n".join(chapter.read_text("utf-8") for chapter in sorted((MANUAL / "chapters").glob("*.html")))
    page = re.sub(r"\{\{about:(\w+)\}\}", lambda place: screen_lead(*texts["screens"][place[1]]), page)
    for place, value in {
        "version": f"<var>{html.escape(version)}</var>",
        "authorsHtml": AUTHORS_HTML,
        "creditsNamesHtml": CREDITS_NAMES_HTML,
        "measures": measures_list(texts["measures"]),
        "sections": sections_table(texts["sections"]),
    }.items():
        page = page.replace("{{" + place + "}}", value)
    if left := re.findall(r"\{\{.*?\}\}", page):
        raise SystemExit(f"unknown places in the chapters: {left}")
    base = MANUAL.as_uri().rstrip("/") + "/"
    return (
        f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>BLACKBOX {version} feature documentation</title>'
        f'<base href="{html.escape(base)}">'
        f'<link rel="stylesheet" href="style.css"></head><body>{page}</body></html>'
    )


def data_uri(file: Path) -> str:
    kind = "font/woff2" if file.suffix == ".woff2" else mimetypes.guess_type(file.name)[0]
    return f"data:{kind};base64,{base64.b64encode(file.read_bytes()).decode()}"


def translations_of(messages: list[str], languages: dict[str, str]) -> dict[str, list[str | None]]:
    """For every language the translations of the page's texts, in the order of the texts; None where there is none."""
    translations = {}
    for code in languages:
        known: dict[str, str] = {}
        for folder in (REPO / "src/locales", DOCS / "locales"):
            file = folder / f"{code}.json"
            if file.exists():
                known |= json.loads(file.read_text("utf-8"))
        if known:
            translations[code] = [known.get(message) for message in messages]
    return translations


def standalone_page(page: str, messages: list[str], languages: dict[str, str], version: str) -> str:
    """The manual as one file for the screen: pictures, fonts and every language inside."""
    style = (MANUAL / "style.css").read_text("utf-8")
    style = re.sub(r"url\(([^)]+\.woff2)\)", lambda font: f"url({data_uri((MANUAL / font[1]).resolve())})", style)
    # Saira has Latin letters only: the others need a plain font beside it
    style = re.sub(r"(?<!font-family:)Saira(?=[;}])", 'Saira,"Fira Sans",Arial,sans-serif', style)
    page = re.sub(r'src="(images/[^"]+)"', lambda picture: f'src="{data_uri(MANUAL / picture[1])}"', page)
    body = re.search(r"<body>(.*)</body>", page, re.S)[1]
    facts = {"languages": languages, "translations": translations_of(messages, languages)}
    options = "".join(f'<option value="{code}" lang="{code}">{html.escape(name)}</option>' for code, name in languages.items())
    script = (DOCS / "manual-language.js").read_text("utf-8") + (DOCS / "manual-page.js").read_text("utf-8")
    return (
        '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        f'<title>BLACKBOX {html.escape(version)}</title><style>{style}{(DOCS / "manual-page.css").read_text("utf-8")}</style></head><body>'
        f'<header class="bar" translate="no"><a href="#contents" aria-label="Contents">☰</a><b>BLACKBOX <i>{html.escape(version)}</i></b><select id="language" aria-label="Language">{options}</select></header>'
        f'<nav class="side" id="side" translate="no"></nav><main>{body}</main>'
        # "<" is written as an escape, so no text can end the script tag
        f'<script type="application/json" id="facts">{json.dumps(facts, ensure_ascii=False, separators=(",", ":")).replace("<", chr(92) + "u003c")}</script>'
        f"<script>{script}</script></body></html>"
    )


def check_files(page: str) -> None:
    missing = [name for name in set(re.findall(r'src="(images/[^"]+)"', page)) if not (MANUAL / name).exists()]
    if missing:
        raise SystemExit(f"pictures missing: {sorted(missing)}")
    for font in (REPO / "resources/blackbox/fonts").glob("*.woff2"):
        if font.read_bytes().startswith(LFS_POINTER):
            raise SystemExit("the fonts are Git LFS pointers: run `git lfs pull` first")


def print_pages(browser_page: Page, version: str, commit: str | None, body: Path, cover: Path) -> None:
    commit_note = f"commit {html.escape(commit)} · " if commit else ""
    footer = (
        '<div style="width:100%;font:8px Arial,sans-serif;color:#7a8270;padding:0 16mm;display:flex;justify-content:space-between">'
        f'<span><b style="color:#5d8a0c">BLACKBOX {version}</b> · by {html.escape(AUTHORS)}</span>'
        f'<span>{commit_note}page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>'
    )
    header = '<div style="width:100%;font:7.5px Arial,sans-serif;color:#9aa290;padding:0 16mm;text-align:right;letter-spacing:.12em">FEATURE DOCUMENTATION</div>'
    paper = {"format": "A4", "print_background": True, "prefer_css_page_size": True}
    browser_page.pdf(path=body, display_header_footer=True, header_template=header, footer_template=footer, outline=True, tagged=True, **paper)
    # the cover once more, without the header and footer
    browser_page.evaluate("document.querySelectorAll('body > section:not(.cover)').forEach((section) => section.remove())")
    browser_page.pdf(path=cover, **paper)


def join_pages(body: Path, cover: Path, version: str, output: Path) -> int:
    """The clean cover in place of page 1; links and bookmarks of the rest stay."""
    writer = pypdf.PdfWriter(clone_from=pypdf.PdfReader(body))
    writer.insert_page(pypdf.PdfReader(cover).pages[0], 0)
    writer.remove_page(1)
    writer.add_metadata({
        "/Title": f"BLACKBOX {version} · Feature documentation",
        "/Author": AUTHORS,
        "/Subject": "Telemetry recorder, live overlay and analyzer for NFSU2.XYZ",
    })
    output.parent.mkdir(parents=True, exist_ok=True)
    writer.write(output)
    return len(writer.pages)


def main() -> None:
    version = blackbox_version()
    shown = manual_version()
    commit = render_commit()
    output = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO / f"build/user_manual/BLACKBOX-{version}-feature-documentation.pdf"
    texts = help_texts()
    page = manual_page(shown, texts)
    check_files(page)
    with tempfile.TemporaryDirectory() as scratch, sync_playwright() as playwright:
        page_file = Path(scratch, "manual.html")
        page_file.write_text(page, "utf-8")
        body, cover = Path(scratch, "body.pdf"), Path(scratch, "cover.pdf")
        browser = playwright.chromium.launch(channel="chrome")
        browser_page = browser.new_page()
        browser_page.goto(page_file.as_uri(), wait_until="networkidle")
        browser_page.evaluate("document.fonts.ready")
        browser_page.add_script_tag(content=(DOCS / "manual-language.js").read_text("utf-8") + ";window.manualLanguage = manualLanguage;")
        messages = browser_page.evaluate(
            "[...new Set(manualLanguage.blocksIn(document.body).map((block) => manualLanguage.messageOf(block.innerHTML)))]"
        )
        print_pages(browser_page, shown, commit, body, cover)
        browser.close()
        pages = join_pages(body, cover, shown, output)
    print(f"manual: {output} ({pages} pages)")
    on_screen = output.with_suffix(".html")
    on_screen.write_text(standalone_page(page, messages, texts["languages"], shown), "utf-8")
    print(f"manual: {on_screen} ({len(messages)} texts, {on_screen.stat().st_size // 1024} kB)")


if __name__ == "__main__":
    main()
