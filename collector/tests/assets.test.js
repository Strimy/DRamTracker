const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  ASSETS,
  checkAssets,
  hashCss,
  updateAssets,
  versionAsset,
  versionStylesheet
} = require("../assets");

const link = '<link rel="stylesheet" href="./styles.css">';
const metricsScript = '<script src="./metrics.js"></script>';
const appScript = '<script src="./app.js"></script>';
const page = `<html><head>${link}</head><body>${metricsScript}${appScript}</body></html>`;

test("versionStylesheet replaces unversioned and older cache keys", () => {
  const first = versionStylesheet(link, "body {}");
  const second = versionStylesheet(first, "body { color: red; }");
  assert.match(first, /\?v=[a-f0-9]{16}/);
  assert.match(second, /\?v=[a-f0-9]{16}/);
  assert.notEqual(first, second);
  assert.equal(hashCss("body {}").length, 16);
});

test("versionAsset replaces script cache keys", () => {
  const asset = ASSETS.find((candidate) => candidate.name === "app.js");
  const first = versionAsset(appScript, "console.log(1);", asset);
  const second = versionAsset(first, "console.log(2);", asset);
  assert.match(first, /\?v=[a-f0-9]{16}/);
  assert.notEqual(first, second);
});

test("versionStylesheet rejects missing and duplicate stylesheet references", () => {
  assert.throws(() => versionStylesheet("", "body {}"), /exactly one/);
  assert.throws(() => versionStylesheet(link + link, "body {}"), /exactly one/);
});

test("every asset change requires and receives a new cache key", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "dram-assets-"));
  const htmlFile = path.join(directory, "index.html");
  const cssFile = path.join(directory, "styles.css");
  const metricsFile = path.join(directory, "metrics.js");
  const appFile = path.join(directory, "app.js");
  const options = { htmlFile, cssFile, metricsFile, appFile };
  try {
    fs.writeFileSync(htmlFile, page);
    fs.writeFileSync(cssFile, "body {}");
    fs.writeFileSync(metricsFile, "console.log(1);");
    fs.writeFileSync(appFile, "console.log(1);");
    const first = updateAssets(options);
    const firstHtml = fs.readFileSync(htmlFile, "utf8");
    assert.equal(first.changed, true);
    assert.equal(checkAssets(options)["styles.css"], first.digests["styles.css"]);
    assert.match(firstHtml, /metrics\.js\?v=[a-f0-9]{16}/);
    assert.match(firstHtml, /app\.js\?v=[a-f0-9]{16}/);

    fs.writeFileSync(cssFile, "body { color: red; }");
    assert.throws(() => checkAssets(options), /cache key is stale/);
    const second = updateAssets(options);
    const secondHtml = fs.readFileSync(htmlFile, "utf8");
    assert.notEqual(second.digests["styles.css"], first.digests["styles.css"]);
    assert.notEqual(secondHtml, firstHtml);
    assert.equal(checkAssets(options)["styles.css"], second.digests["styles.css"]);

    fs.writeFileSync(appFile, "console.log(2);");
    assert.throws(() => checkAssets(options), /cache key is stale/);
    const third = updateAssets(options);
    assert.notEqual(third.digests["app.js"], second.digests["app.js"]);
    assert.equal(checkAssets(options)["app.js"], third.digests["app.js"]);
    assert.equal(updateAssets(options).changed, false);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
