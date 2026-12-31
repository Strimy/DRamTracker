# DRamTracker

Track daily DRAM spot prices, compare recent market movement, and visualize price history. The repository contains two independent projects: a dependency-free static frontend and a Node.js price collector scheduled with GitHub Actions.

## Projects

| Path | Purpose |
| --- | --- |
| `frontend/` | Static HTML, CSS, and JavaScript dashboard. No framework, backend, package install, or build step. |
| `collector/` | Backfill and current-price collector. Validates observations and atomically regenerates the frontend data file. |
| `frontend/data/prices.js` | Generated pricing dataset loaded directly with a classic `<script>` tag. Do not edit it manually. |
| `.github/workflows/` | CI and the scheduled pricing-data pull request automation. |

## Run the frontend

Open `frontend/index.html` directly in a browser, or serve it on loopback:

```bash
python3 -m http.server 8080 --bind 127.0.0.1 --directory frontend
```

Then open `http://127.0.0.1:8080`. The page reads `window.DRAM_PRICES` from `frontend/data/prices.js`; it makes no browser API requests.

The dashboard includes:

- Current price and 24-hour, 7-day, and 31-day movements for each series.
- Selectable DDR5, DDR4 8Gb, and GDDR6 series.
- An interactive SVG chart with 7-day, 30-day, 90-day, and full-history ranges.
- A recent-session table and per-observation source attribution.

Deploy the contents of `frontend/` to any static host. If deployment follows `main`, merge the automated pricing pull request to publish new data.

## Collect prices

Node.js 22 or newer is required. There are no npm dependencies.

```bash
npm run backfill
npm run update
```

`backfill` retrieves all available daily DDRWatcher series and replaces the generated dataset. Run `update` afterward to merge current DRAMeXchange observations. `update` can also run on its own for daily collection:

- Same-day observations replace earlier backfill values, allowing a direct source to take precedence.
- Dates are sorted and deduplicated.
- DRAMeXchange GMT+8 timestamps are converted to UTC before assigning an observation date.
- Invalid prices, missing products, malformed timestamps, and inconsistent series are rejected.
- The output is written atomically.
- A no-op run preserves `updatedAt` and leaves the file unchanged.

### Series and sources

| Series | Historical data | Current data |
| --- | --- | --- |
| DDR5 16Gb (2Gx8) 4800/5600 | DDRWatcher `ddr5_chip_spot` | DRAMeXchange session average for the same product |
| DDR4 8Gb (1Gx8) 3200 | DDRWatcher `ddr4_chip_spot` | DRAMeXchange session average for the exact `DDR4 8Gb (1Gx8) 3200` row |
| GDDR6 8Gb | DDRWatcher `gddr6_spot` | DRAMeXchange session average for the same product |

DDR4 uses the same backfill/current-source structure as the other series: stored DDRWatcher history and an exact DRAMeXchange row for current observations. Variations are calculated client-side from the stored daily prices. DRAMeXchange can publish a product timestamp older than the collection day; the collector preserves that timestamp instead of treating a stale quote as a new observation.

Historical data: [DDRWatcher](https://ddrwatcher.com/). Current exact-product data: [DRAMeXchange](https://www.dramexchange.com/). Prices are spot chip or source-series values in USD, not retail memory-kit prices.

## Scheduled updates

`.github/workflows/update-prices.yml` runs six times per day at 00:00, 04:00, 08:00, 12:00, 16:00, and 20:00 UTC (`0 */4 * * *`), and can also be started manually with **Run workflow**. The schedule takes effect when the workflow is on `main`. It retrieves prices and runs all checks; runs with no price changes do not commit or open a pull request. When data changes:

1. Commits `frontend/data/prices.js` to `vibe/daily-pricing-data`.
2. Pushes without force and opens a pull request against `main`, or updates the existing open pull request by pushing to its branch.
3. Leaves `main` untouched until a maintainer merges the data pull request.

The workflow needs the default `GITHUB_TOKEN` with `contents: write` and `pull-requests: write`. It does not use stored credentials or push directly to `main`.

## Movement calculations

- **24 hours:** latest observation versus the latest observation on or before the 24-hour target; weekends and market holidays use the most recent prior session.
- **7 days / 31 days:** latest observation versus the latest observation on or before the corresponding calendar-day target.
- **Chart ranges:** calendar-day cutoffs relative to the latest observation; **All** includes the complete stored history.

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

The tests cover HTML parsing, GMT+8 conversion, DDRWatcher mapping, data validation, atomic JavaScript round-trips, same-day merging, no-op updates, frontend movement calculations, chart ranges, and the generated dataset. Network access is only used by the explicit backfill/update commands, not by the test suite.
