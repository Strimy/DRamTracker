# DRamTracker

Track daily DRAM spot prices, compare recent market movement, and visualize price history. The repository contains two independent projects: a dependency-free static frontend and a Node.js price collector scheduled with GitHub Actions.

## Projects

| Path | Purpose |
| --- | --- |
| `frontend/` | Static HTML, CSS, and JavaScript dashboard. No framework, backend, package install, or build step. |
| `collector/` | Backfill and current-price collector. Validates observations and atomically regenerates the frontend data file. |
| `frontend/data/prices.js` | Generated pricing dataset loaded directly with a classic `<script>` tag. Do not edit it manually. |
| `.github/workflows/` | CI, scheduled live-branch pricing updates, and Pages deployment. |

## Run the frontend

Open `frontend/index.html` directly in a browser, or serve it on loopback:

```bash
python3 -m http.server 8080 --bind 127.0.0.1 --directory frontend
```

Then open `http://127.0.0.1:8080`. The page reads `window.DRAM_PRICES` from `frontend/data/prices.js`; it makes no browser API requests.

The dashboard includes:

- **Chips** and **Modules** tabs with current prices and 24-hour, 7-day, 31-day, and 1-year movements.
- Selectable DDR5, DDR4 8Gb, GDDR6, DDR5 UDIMM, DDR5 RDIMM, and DDR4 UDIMM series.
- An interactive SVG chart with 7-day, 30-day, 90-day, and full-history ranges. The default range is full history, and the Modules tab only offers the full-history view.
- A recent-session table and per-observation source attribution.
- Empty variations and chart states when a new module series does not have enough history yet.

## GitHub Pages

`.github/workflows/pages.yml` publishes the contents of `frontend/` as the site root on every push to `vibe/daily-pricing-data` and through manual workflow dispatch. The dashboard is then available at [https://strimy.github.io/DRamTracker/](https://strimy.github.io/DRamTracker/) without the `/frontend/` path prefix. There is no build step.

To activate this deployment:

1. Merge the workflow into `main` and sync `main` into `vibe/daily-pricing-data`.
2. In **Settings → Pages → Build and deployment → Source**, select **GitHub Actions** instead of **Deploy from a branch**.
3. If no deployment starts automatically, open **Actions → Deploy frontend to Pages → Run workflow**.

The workflow uses `contents: read`, `pages: write`, and `id-token: write`. It does not run for pull requests. The previous `/frontend/` URL is replaced by the root URL.

## Collect prices

Node.js 22 or newer is required. There are no npm dependencies.

```bash
npm run backfill
npm run update
```

`backfill` retrieves the available daily DDRWatcher chip series and replaces the generated dataset with those histories. Run `update` afterward to merge current DRAMeXchange observations and append current-only module series. Because backfill replaces the dataset, it also resets accumulated module history; use `update` alone for routine collection.

- Same-day observations replace earlier backfill values, allowing a direct source to take precedence.
- Dates are sorted and deduplicated.
- DRAMeXchange GMT+8 timestamps are converted to UTC before assigning an observation date.
- New module series start with their first direct observation; missing chip history is still rejected.
- Invalid prices, missing products, malformed timestamps, and inconsistent series are rejected.
- The output is written atomically.
- A no-op run preserves `updatedAt` and leaves the file unchanged.

### Monthly backfill from Wayback Machine

Module series normally accumulate daily observations, and chip series start when the stored DDRWatcher history begins. To add archived observations, preview the backfill first and then run it without `--dry-run`:

```bash
npm run backfill:wayback -- --from 2025-09 --to 2026-01 --category chips --dry-run
npm run backfill:wayback -- --from 2025-09 --to 2026-01 --category chips
```

The range defaults to the current UTC year; `--year YYYY` selects a single calendar year. `--category` accepts `chips`, `modules` (the default), or `all`. The command:

- Queries the Wayback CDX API for the DRAMeXchange homepage and selects the latest capture in each capture month of the range.
- Skips series rows missing from a capture with a warning; months without captures produce no points. A capture with invalid rows still aborts before anything is written.
- Matches historical DRAMeXchange item names recorded as `current.aliases` in `collector/src/config.js` (DDR5 16G was renamed to DDR5 16Gb in early 2026).
- Uses DRAMeXchange's actual `Last Update` timestamp, then keeps at most one observation per actual source month within the range.
- Preserves every existing daily observation. A direct same-day observation takes precedence over an archived copy.
- Keeps `source: "dramexchange"` and adds `archiveUrl` and `capturedAt` provenance to each archived point.
- Sends snapshot requests sequentially with a one-second pause and does not automatically retry HTTP errors. If Wayback returns HTTP 429, rerun later from a network where access is allowed.

The write command atomically updates `frontend/data/prices.js`. Review the resulting diff and publish it through the normal pull-request process. Tests use fixtures and never contact Wayback.

### Series and sources

| Tab | Series | Historical data | Current data |
| --- | --- | --- | --- |
| Chips | DDR5 16Gb (2Gx8) 4800/5600 | DDRWatcher `ddr5_chip_spot` | DRAMeXchange session average for the same product |
| Chips | DDR4 8Gb (1Gx8) 3200 | DDRWatcher `ddr4_chip_spot` | DRAMeXchange session average for the exact `DDR4 8Gb (1Gx8) 3200` row |
| Chips | GDDR6 8Gb | DDRWatcher `gddr6_spot` | DRAMeXchange session average for the same product |
| Modules | DDR5 UDIMM 16GB 4800/5600 | Starts with the first direct observation | DRAMeXchange session average for the exact module row |
| Modules | DDR5 RDIMM 32GB 4800/5600 | Starts with the first direct observation | DRAMeXchange session average for the exact module row |
| Modules | DDR4 UDIMM 16GB 3200 | Starts with the first direct observation | DRAMeXchange session average for the exact module row |

DDR4 uses the same backfill/current-source structure as the other chip series: stored DDRWatcher history and an exact DRAMeXchange row for current observations. Variations are calculated client-side from the stored daily prices. DRAMeXchange can publish a product timestamp older than the collection day; the collector preserves that timestamp instead of treating a stale quote as a new observation.

DDRWatcher does not expose daily module series through its public API. By default, module history starts with the latest available DRAMeXchange observation and accumulates through scheduled updates. The optional Wayback command can add one archived observation per source month as described above. Chip history and weekly module averages are never substituted; until enough module observations exist, variations show `—` and the chart shows its empty state.

Historical chip data: [DDRWatcher](https://ddrwatcher.com/). Current exact-product chip and module data: [DRAMeXchange](https://www.dramexchange.com/). Prices are USD session averages or source-series values; chip and module histories are kept separate, and module prices are not retail memory-kit quotes.

## Scheduled updates

`.github/workflows/update-prices.yml` runs six times per day at 00:00, 04:00, 08:00, 12:00, 16:00, and 20:00 UTC (`0 */4 * * *`), and can also be started manually with **Run workflow**. The schedule takes effect when the workflow is on `main`. Each run:

1. Checks out `vibe/daily-pricing-data` and merges `origin/main` into it, bringing code changes to the live branch while preserving its newer data.
2. Retrieves current prices and runs all checks.
3. Commits `frontend/data/prices.js` only when a price changed.
4. Pushes the live branch without force, including any merge commit even when prices did not change.

The automation never creates pull requests and never pushes to `main`. If neither prices nor the merge changed anything, it creates no commit and the push reports that the branch is up to date. Every push to `vibe/daily-pricing-data` triggers the Pages workflow, publishing the latest frontend and pricing data at the site root.

To move the latest data back into the code branch, a maintainer can manually merge `vibe/daily-pricing-data` into `main`. The update-prices workflow needs only the default `GITHUB_TOKEN` with `contents: write`; it does not use stored credentials.

## Movement calculations

- **24 hours:** latest observation versus the latest observation on or before the 24-hour target; weekends and market holidays use the most recent prior session.
- **7 days / 31 days:** latest observation versus the latest observation on or before the corresponding calendar-day target.
- **1 year:** latest observation versus the latest observation on or before the 365-day target. If the stored history is shorter, the first available observation is used instead. The indicator shows `—` only when no distinct baseline observation exists.
- **Chart ranges:** calendar-day cutoffs relative to the latest observation; **All** includes the complete stored history and is the default. The Modules tab is fixed to **All**.

## Asset cache invalidation

`frontend/index.html` references `styles.css`, `metrics.js`, and `app.js` with a `?v=` query containing the first 16 hexadecimal characters of each file's SHA-256 hash. After every edit to those assets, run:

```bash
npm run assets:update
```

Commit the resulting `frontend/index.html` change with the assets. `npm test` and `npm run check` fail when any hash is stale, so CI prevents outdated cache keys from being merged.

GitHub Pages currently sends `Cache-Control: max-age=600` for both HTML and CSS. A browser can therefore use the previous HTML for up to 10 minutes after deployment. Once it fetches the updated HTML, the new content-hashed CSS URL bypasses every previously cached stylesheet. A single hard refresh immediately after deployment avoids that HTML-cache delay.

## Verification

```bash
npm test
npm run check
```

The tests cover HTML parsing, GMT+8 conversion, DDRWatcher mapping, exact module rows, Wayback CDX parsing, monthly capture selection, non-destructive archive merging, category validation and filtering, current-only series insertion, data validation, atomic JavaScript round-trips, same-day merging, no-op updates, frontend movement calculations, chart ranges, tab markup, pricing and Pages workflow configuration, and the generated dataset. Network access is only used by the explicit backfill/update commands, not by the test suite.
