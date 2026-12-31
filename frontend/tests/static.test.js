const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const frontendDirectory = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(frontendDirectory, "index.html"), "utf8");
const app = fs.readFileSync(path.join(frontendDirectory, "app.js"), "utf8");
const css = fs.readFileSync(path.join(frontendDirectory, "styles.css"), "utf8");

test("every JavaScript element reference exists in the HTML", () => {
  const ids = [...app.matchAll(/getElementById\("([^"]+)"\)/g)].map((match) => match[1]);
  assert.ok(ids.length > 10);
  for (const id of new Set(ids)) {
    assert.match(html, new RegExp(`id="${id}"`), `Missing #${id}`);
  }
});

test("the page loads only local classic scripts in dependency order", () => {
  const sources = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((match) => match[1]);
  assert.deepEqual(sources, ["./data/prices.js", "./metrics.js", "./app.js"]);
  for (const source of sources) {
    assert.ok(fs.existsSync(path.join(frontendDirectory, source)), source);
  }
  assert.match(html, /<link rel="stylesheet" href="\.\/styles\.css\?v=[a-f0-9]{16}">/);
});

test("mobile chart shows the full range without horizontal clipping", () => {
  const mobileStyles = css.split("@media (max-width: 600px)")[1];
  const chartWrap = mobileStyles.match(/\.chart-wrap\s*\{([^}]*)\}/);
  const priceChart = mobileStyles.match(/#price-chart\s*\{([^}]*)\}/);
  assert.ok(chartWrap);
  assert.doesNotMatch(chartWrap[1], /overflow-x/);
  assert.ok(!priceChart || !/min-width/.test(priceChart[1]));
});

test("market selector keeps three compact cards in one mobile row", () => {
  const tabletStyles = css.split("@media (max-width: 850px)")[1].split("@media (max-width: 600px)")[0];
  const mobileStyles = css.split("@media (max-width: 600px)")[1];
  const mobileGrid = mobileStyles.match(/\.series-grid\s*\{([^}]*)\}/);
  assert.ok(mobileGrid);
  assert.match(mobileGrid[1], /grid-template-columns:\s*repeat\(3,/);
  assert.doesNotMatch(tabletStyles, /\.series-grid,\s*\.movement-grid\s*\{[^}]*grid-template-columns:\s*1fr/);
  assert.match(mobileStyles, /\.mini-changes\s*\{\s*display:\s*none;/);
});

test("chart header keeps market and price on one line without visible subtitles", () => {
  const mobileStyles = css.split("@media (max-width: 600px)")[1];
  assert.doesNotMatch(html, /<section class="hero"/);
  assert.doesNotMatch(html, /class="section-kicker"/);
  assert.match(html, /id="chart-description" class="chart-subtitle" hidden/);
  assert.match(html, /id="chart-unit" class="chart-subtitle" hidden/);
  assert.match(css, /\.panel-header\s*\{[^}]*flex-wrap:\s*nowrap;[^}]*align-items:\s*center;/);
  assert.doesNotMatch(mobileStyles, /\.panel-header[^{]*\{[^}]*flex-direction:\s*column/);
  assert.match(mobileStyles, /\.chart-current\s*\{[^}]*justify-items:\s*end;/);
});

test("mixed-source notices wrap instead of being clipped", () => {
  assert.match(app, /series\.notice/);
  assert.match(css, /\.chart-toolbar-notice\s*\{[^}]*flex-direction:\s*column;/);
  assert.match(css, /\.source-link-notice\s*\{[^}]*white-space:\s*normal;/);
});
