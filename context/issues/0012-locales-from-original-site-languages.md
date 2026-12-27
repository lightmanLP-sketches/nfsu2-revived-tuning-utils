# ISSUE-0012 — Localize the tools into the original site's languages

- **Source:** developer
- **Kind:** task
- **Status:** open
- **Area:** localization / accessibility / UI copy

## Complaint

> Make locales for different languages, based on list on the original site. Just simple accessability with low priority.

## Context

Low-priority accessibility work: make the UI available in the languages listed on the original site. Use that language list as the reference for locale coverage and confirm it before implementing. The original site's language mapping includes: English (`en`), French (`fr`), German (`de`), Italian (`it`), Spanish (`es`), Dutch (`nl`), Swedish (`sv`), Danish (`da`), Finnish (`fi`), Korean (`ko`), Chinese Traditional (`zh-Hant`), Japanese (`ja`), Russian (`ru`), Thai (`th`), Portuguese Brazil (`pt-BR`), Polish (`pl`), Turkish (`tr`), Hungarian (`hu`), Ukrainian (`uk`), Czech (`cs`), Slovak (`sk`) and Greek (`el`).

Scope to decide while implementing: which tools/surfaces get locales first (analyzer UI/help/tips/guide, recorder/live widgets, landing/manual as practical), how language is chosen (user setting and/or browser language with an English fallback), and how saved settings/data remain compatible across locales.

## Desired outcome

A simple locale mechanism and initial translated locales based on the original site's language list, with English fallback and incremental translation support. Keep it lightweight; no heavy framework unless justified. Low priority, but accessible language selection should be discoverable.
