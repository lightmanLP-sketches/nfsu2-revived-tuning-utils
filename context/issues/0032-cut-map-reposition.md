# ISSUE-0032 — A manual cut leaves maps at the old position

- **Kind:** issue
- **Source:** developer
- **Status:** fixed
- **Area:** analyzer / Start & finish, track maps, replay camera

## Complaint

Developer:

> добавь ишью, если вручную подрезать запись через cut, нужно перепозиционировать карту.
> попробуй сам пофиксить

## Conclusion

`✂ Start & finish…` changes the route's timed stretch, but track-map zoom/pan (`map-zoom.ts`) and the Replay
camera kept their old coordinates, so the views could stay positioned at the old stretch. Applying a cut (the dialog, Auto-crop or the top bar Finish at)
now forgets the saved map views for that route and resets the Replay camera zoom/pan, so rendered maps fit the new
cut automatically. Guarded by `src/meta/tests/analyzer-map-views.test.ts`.

The same reset also covers Auto-crop and the top bar `Finish at` field, which change the timed stretch without opening the dialog.
