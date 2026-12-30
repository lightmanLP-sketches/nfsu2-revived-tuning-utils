# HIST-0063 — Interactive contextual guides for analyzer screens

- **Date:** 2026-12-30
- **Status:** implemented; guides translated in 5.12.0
- **Area:** analyzer / help, guided tour, settings

## Context

The analyzer has a long feature manual and Help & guide, plus a passive 13-step tour. The manual describes every screen as reference, but it is long and does not show what to do in practice; the tour covers only selected screens and advances by `Next` without requiring real actions.

## Ideas agreed

- Keep the long manual, the current Help & guide and the existing newcomer tour untouched.
- Add a separate layer of short interactive guides per screen; not story missions and not another wall of text.
- A guide explains what the user is looking at and what is happening, in plain words; it may require real actions (pick laps, press a button) and waits for them instead of only offering `Next`.
- Auto-trigger a guide when its screen has the data it needs (for example two suitable laps for Head to head, two groups for Tune vs tune), and also expose it on demand with a `Guide` button inside the page.
- Any guide is skippable at any moment: skip a step or close the whole guide; nothing is blocked and nothing is penalised.
- Remember per-guide state (`done` / `skipped`) so an auto-triggered guide never bothers the user again; manual launch remains possible.
- Put a global switch to turn automatic guides off (and reset their remembered state) in Help & guide.

## Implementation thoughts

- Reuse the existing tour card/frame placement if possible, but treat action-required steps as a first-class step type: passive `Next`, or wait for a selector/event/condition before advancing.
- Keep guide definitions as data per tab: id, required context/data, steps with target, text and optional required action.
- Evaluate auto-trigger after a screen is rendered and its data/counts are known; only while its tab is current, no dialog/guide is open, and the guide has not been answered. Do not switch tabs by itself.
- Store per-guide answered state and the global auto-guide switch in analyzer settings so it survives reloads and follows the existing settings persistence.
- Pass derived availability flags from the app (can compare laps, can compare tunes, etc.) instead of coupling guide definitions to the analyzer model.

## Open points

- Exact per-screen trigger conditions and how many guides to ship first.
- Whether a guide triggers only on entering its tab or also when data becomes suitable while the tab is open.
- Where the page-level `Guide` button sits on each screen.
- How guide state is shaped in `Settings` and whether any migration is needed for existing saved settings.
- Interaction with the existing newcomer tour and dialogs.
