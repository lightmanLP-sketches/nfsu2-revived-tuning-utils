# ISSUE-0020 — One shared settings modal for the Blackbox and live views

- **Source:** developer
- **Kind:** task
- **Status:** fixed
- **Area:** settings / blackbox / live telemetry / UI

## Complaint

> надо сделать общее меню настроек на обе вьюхи - и на блекбокс и на лайв. тоесть мы берем опции из их источников, но складываем в одну общую настройку. при этом значок настроек с встроенной вьюхи в блекбокс с лайва пропадает. надо определиться с дизайном для удобства. возможно стоит взять большое модальное окно под меню как под анализатор (только не iframe и не настолько жирное). естественно это не подходит виджет версии это норма.
>
> у индивидуальных билдов будет та же модалка, но только с их опциями.

## Context

Today settings are split by view and mounted in separate panels:

- The Blackbox recorder has its own options panel (`src/blackbox/ui/options.ts`) and shared settings menu (`src/blackbox/settings/menu.ts`): keys, themes, themes maker, Settings file, Reload BLACKBOX, update/declutter and the Delta times section.
- The live overlay has its own ⚙ menu (`src/live/menu.ts`): What to show, How each part looks, Layout and look, RPM zones, plus shared Delta times and add-on sections. When the overlay is present, the shared settings logic moves the Delta times section from the recorder menu into the live menu (`SettingsMenu.moveDeltaToLive()`), so the options end up split across two different menus.
- The analyzer already uses a large modal/dialog pattern for some views (for example Help and the Clear… dialog), but the new settings modal should not use an iframe or be as heavy as the analyzer.
- Widget/standalone-host builds receive settings from the host (`src/blackbox/targets/widget/settings.ts`, `src/live/targets/widget/host.ts`) and are explicitly out of scope for this change.

## Desired outcome

Make one shared settings modal used by both the Blackbox view and the live telemetry view. It combines the options from both sources into one settings surface while preserving each option's storage and behavior. Decide a clear, comfortable design — likely a large modal/frame similar in spirit to the analyzer's, but lightweight, not an iframe and not as heavy.

When the live telemetry view is embedded in Blackbox, the live view's own settings icon (⚙) disappears; settings are opened from the shared/Blackbox entry point instead. Standalone/individual builds get the same modal, but containing only the options relevant to that build. Widget builds keep their current host-provided settings behavior.

## Conclusion (2026-12-29)

One window with a list of pages (Recorder, Live telemetry, General), the page beside it and one search over all of them (HIST-0060):

- the recorder's ⚙ opens it; the overlay's ⚙ is there only without the recorder;
- the recorder alone and the overlay alone open the same window with their own pages only;
- every option keeps its place in the storage; a settings file from before loads as it did;
- no iframe; it can be moved, and the overlay can be arranged while it is open;
- widgets are untouched.

Looked at in all six themes, in small windows and in full screen, with the one extension, with the two separate ones and with each tool alone.
