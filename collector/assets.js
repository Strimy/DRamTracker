const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const HTML_FILE = path.join(__dirname, "..", "frontend", "index.html");
const CSS_FILE = path.join(__dirname, "..", "frontend", "styles.css");
const STYLESHEET_PATTERN = /(<link rel="stylesheet" href=")\.\/styles\.css(?:\?v=[a-f0-9]{16})?(">)/;

function hashCss(css) {
  return crypto.createHash("sha256").update(css).digest("hex").slice(0, 16);
}

function versionStylesheet(html, css) {
  const matches = html.match(new RegExp(STYLESHEET_PATTERN.source, "g")) || [];
  if (matches.length !== 1) {
    throw new Error(`Expected exactly one stylesheet reference, found ${matches.length}`);
  }
  const digest = hashCss(css);
  return html.replace(STYLESHEET_PATTERN, (match, prefix, suffix) => (
    `${prefix}./styles.css?v=${digest}${suffix}`
  ));
}

function checkAssets({ htmlFile = HTML_FILE, cssFile = CSS_FILE } = {}) {
  const html = fs.readFileSync(htmlFile, "utf8");
  const css = fs.readFileSync(cssFile, "utf8");
  const expected = versionStylesheet(html, css);
  if (html !== expected) {
    throw new Error("Stylesheet cache key is stale. Run npm run assets:update and commit frontend/index.html.");
  }
  return hashCss(css);
}

function updateAssets({ htmlFile = HTML_FILE, cssFile = CSS_FILE } = {}) {
  const html = fs.readFileSync(htmlFile, "utf8");
  const css = fs.readFileSync(cssFile, "utf8");
  const updated = versionStylesheet(html, css);
  const changed = html !== updated;
  if (changed) {
    const temporaryPath = `${htmlFile}.${process.pid}.tmp`;
    try {
      fs.writeFileSync(temporaryPath, updated, { encoding: "utf8", flag: "wx" });
      fs.renameSync(temporaryPath, htmlFile);
    } finally {
      if (fs.existsSync(temporaryPath)) {
        fs.unlinkSync(temporaryPath);
      }
    }
  }
  return { changed, digest: hashCss(css) };
}

if (require.main === module) {
  try {
    if (process.argv.includes("--write")) {
      const result = updateAssets();
      console.log(`${result.changed ? "Updated" : "Current"} stylesheet cache key: ${result.digest}`);
    } else {
      console.log(`Stylesheet cache key is current: ${checkAssets()}`);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = {
  HTML_FILE,
  CSS_FILE,
  checkAssets,
  hashCss,
  updateAssets,
  versionStylesheet
};
