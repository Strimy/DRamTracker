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
  assert.deepEqual(sources.map((source) => source.split("?")[0]), ["./data/prices.js", "./metrics.js", "./app.js"]);
  assert.equal(sources[0], "./data/prices.js");
  assert.match(sources[1], /^\.\/metrics\.js\?v=[a-f0-9]{16}$/);
  assert.match(sources[2], /^\.\/app\.js\?v=[a-f0-9]{16}$/);
  for (const source of sources) {
    const pathname = source.split("?")[0];
    assert.ok(fs.existsSync(path.join(frontendDirectory, pathname)), source);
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

test("market selector keeps three cards and all variations in one mobile row", () => {
  const mobileStyles = css.split("@media (max-width: 600px)")[1];
  const mobileGrid = mobileStyles.match(/\.series-grid\s*\{([^}]*)\}/);
  assert.ok(mobileGrid);
  assert.match(mobileGrid[1], /grid-template-columns:\s*repeat\(3,/);
  assert.match(mobileStyles, /\.mini-changes\s*\{[^}]*display:\s*grid;/);
  assert.match(mobileStyles, /\.mini-change\s*\{[^}]*display:\s*flex;/);
  assert.match(app, /makeMiniChange\("24h", current\.day\)/);
  assert.match(app, /makeMiniChange\("7d", current\.week\)/);
  assert.match(app, /makeMiniChange\("31d", current\.month\)/);
  assert.match(app, /makeMiniChange\("1y", current\.year\)/);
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

test("market source subtitles stay consistent", () => {
  assert.doesNotMatch(app, /series\.notice|source-link-notice|chart-toolbar-notice/);
  assert.doesNotMatch(css, /\.source-link-notice|\.chart-toolbar-notice/);
});

test("duplicate movement and method sections stay removed", () => {
  assert.doesNotMatch(html, /id="movement-grid"/);
  assert.doesNotMatch(html, /<aside class="method-note"/);
  assert.doesNotMatch(app, /renderMovement|movementGrid|makeMovementCard/);
  assert.doesNotMatch(css, /\.movement-grid|\.movement-card|\.method-note/);
});

test("category tabs filter cards and remain usable on mobile", () => {
  assert.match(html, /id="market-tabs" class="market-tabs" role="tablist"/);
  assert.match(html, /id="market-panel" class="overview-section" role="tabpanel"/);
  assert.match(app, /metrics\.filterByCategory\(data\.series, state\.category\)/);
  assert.match(app, /button\.dataset\.category = category\.id/);
  assert.match(app, /setAttribute\("role", "tab"\)/);
  assert.match(app, /event\.key !== "ArrowLeft" && event\.key !== "ArrowRight"/);
  assert.match(css, /\.market-tab\[aria-selected="true"\]/);
  const mobileStyles = css.split("@media (max-width: 600px)")[1];
  assert.match(mobileStyles, /\.market-tabs\s*\{[^}]*display:\s*flex;/);
  assert.match(mobileStyles, /\.market-tab\s*\{[^}]*flex:\s*1;/);
});

test("modules only offer the all range and chips default to all", () => {
  assert.match(app, /range: "all"/);
  assert.match(app, /state\.category === "modules"/);
  assert.match(app, /state\.range = "all"/);
  assert.match(app, /button\.hidden = allOnly && buttonRange !== "all"/);
  assert.match(html, /data-range="30" aria-pressed="false"/);
  assert.match(html, /data-range="all" aria-pressed="true"/);
});

test("single-observation series retain a recent price row", () => {
  assert.match(app, /Math\.max\(0, series\.points\.length - 7\)/);
});
