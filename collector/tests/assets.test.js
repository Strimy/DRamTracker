const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  checkAssets,
  hashCss,
  updateAssets,
  versionStylesheet
} = require("../assets");

const link = '<link rel="stylesheet" href="./styles.css">';

test("versionStylesheet replaces unversioned and older cache keys", () => {
  const first = versionStylesheet(link, "body {}");
  const second = versionStylesheet(first, "body { color: red; }");
  assert.match(first, /\?v=[a-f0-9]{16}/);
  assert.match(second, /\?v=[a-f0-9]{16}/);
  assert.notEqual(first, second);
  assert.equal(hashCss("body {}").length, 16);
});

test("versionStylesheet rejects missing and duplicate stylesheet references", () => {
  assert.throws(() => versionStylesheet("", "body {}"), /exactly one/);
  assert.throws(() => versionStylesheet(link + link, "body {}"), /exactly one/);
});

test("every CSS change requires and receives a new cache key", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "dram-assets-"));
  const htmlFile = path.join(directory, "index.html");
  const cssFile = path.join(directory, "styles.css");
  try {
    fs.writeFileSync(htmlFile, `<html><head>${link}</head></html>`);
    fs.writeFileSync(cssFile, "body {}");
    const first = updateAssets({ htmlFile, cssFile });
    const firstHtml = fs.readFileSync(htmlFile, "utf8");
    assert.equal(first.changed, true);
    assert.equal(checkAssets({ htmlFile, cssFile }), first.digest);

    fs.writeFileSync(cssFile, "body { color: red; }");
    assert.throws(() => checkAssets({ htmlFile, cssFile }), /cache key is stale/);
    const second = updateAssets({ htmlFile, cssFile });
    const secondHtml = fs.readFileSync(htmlFile, "utf8");
    assert.notEqual(second.digest, first.digest);
    assert.notEqual(secondHtml, firstHtml);
    assert.equal(checkAssets({ htmlFile, cssFile }), second.digest);
    assert.equal(updateAssets({ htmlFile, cssFile }).changed, false);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
