# 05 — publish-v4-master

- Subagent: `publish-v4-master`
- Completed: `2026-12-23T22:42:25.302Z`
- Source order: 5

---

Готово. Ветку `master` обновил через merge тега `v4`, без squash и без переписывания истории.

**Что сделано**
- В отдельном клоне `D:/desk/tmp/nfsu2-v4-publish` (основной checkout не трогал):
  - `master` был на `5abe667`, тег `v4` — аннотированный `233699e` → коммит `7eb5e84`.
  - Выполнен `git merge --no-ff --no-commit v4`.
  - Конфликты в `.gitattributes`, `.github/workflows/ci.yml`, `README.md`, `package.json`, `scripts/build.mjs` разрешены в пользу `v4`: в нём уже были все изменения master-коммитов `0244497`, `754180e`, `5abe667` (Linux-нормализация CSS, каналы `/experimental`, converter-fallback в CI) плюс новые фичи.
  - Итоговое дерево merge-коммита идентично дереву `v4`.
- Merge-коммит: `e46e26686ca8909f8fd3a76bf6511c7abb8e5aea` — `Merge v4 into master`, родители: `5abe667` и `7eb5e84`.
- Тег `v4` не двигал и не пересоздавал.
- Проверки локально: `npm test` — 169/169 pass, `npm run typecheck` — ok, `npm run build` и `node scripts/build.mjs --experimental` — ok.
- Push: `git push origin master` → `5abe667..e46e266  master -> master`.
- GitHub Actions run `51455461673`: **success** (Test, Build and publish stable+experimental, Deploy Pages).
- Rolling-релизы `latest` и `preview` обновлены, расширения/юзерскрипты/виджеты загружены, Pages задеплоен. CI отдельно править не пришлось: смерженный workflow `v4` уже включает актуальную раскладку каналов и converter-fallback, и он прошёл целиком.

**Для основного агента по `experimental/main`**
- Сейчас `master` = `e46e266` (дерево = `v4`).
- `origin/experimental/main` всё ещё на `fd5919c` (родитель `v4`), а локальная `experimental/main` ушла дальше (сейчас `0b59484`).
- У локальной `experimental/main` файл `.github/workflows/ci.yml` уже побайтно совпадает с master; отличие в `scripts/build.mjs` только одно — добавленный `GM_addValueChangeListener` в `GRANTS`.
- Что сделать основному агенту: влить `master` (или `origin/master` после fetch) в `experimental/main` merge-коммитом, без squash/rebase и без force-push; конфликты в исходниках решать в пользу более новых изменений `experimental/main`, а CI-файл оставить как в master/v4. После push в `experimental/main` CI сам пересоберёт `/experimental` и обновит `preview`-релиз, не ломая стабильный `latest`.
