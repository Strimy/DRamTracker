const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const HTML_FILE = path.join(__dirname, "..", "frontend", "index.html");
const CSS_FILE = path.join(__dirname, "..", "frontend", "styles.css");
const METRICS_FILE = path.join(__dirname, "..", "frontend", "metrics.js");
const APP_FILE = path.join(__dirname, "..", "frontend", "app.js");
const ASSETS = [
  {
    name: "styles.css",
    option: "cssFile",
    file: CSS_FILE,
    pattern: /(<link rel="stylesheet" href=")\.\/styles\.css(?:\?v=[a-f0-9]{16})?(">)/
  },
  {
    name: "metrics.js",
    option: "metricsFile",
    file: METRICS_FILE,
    pattern: /(<script src=")\.\/metrics\.js(?:\?v=[a-f0-9]{16})?("><\/script>)/
  },
  {
    name: "app.js",
    option: "appFile",
    file: APP_FILE,
    pattern: /(<script src=")\.\/app\.js(?:\?v=[a-f0-9]{16})?("><\/script>)/
  }
];

function hashContent(content) {
  return crypto.createHash("sha256").update(content).digest("hex").slice(0, 16);
}

function hashCss(css) {
  return hashContent(css);
}

function versionAsset(html, content, asset) {
  const matches = html.match(new RegExp(asset.pattern.source, "g")) || [];
  if (matches.length !== 1) {
    throw new Error(`Expected exactly one ${asset.name} reference, found ${matches.length}`);
  }
  const digest = hashContent(content);
  return html.replace(asset.pattern, (match, prefix, suffix) => (
    `${prefix}./${asset.name}?v=${digest}${suffix}`
  ));
}

function versionStylesheet(html, css) {
  return versionAsset(html, css, ASSETS[0]);
}

function versionAssets(html, sources) {
  return ASSETS.reduce((result, asset) => (
    versionAsset(result, sources[asset.name], asset)
  ), html);
}

function readSources(options) {
  return Object.fromEntries(ASSETS.map((asset) => [
    asset.name,
    fs.readFileSync(options[asset.option] || asset.file, "utf8")
  ]));
}

function getDigests(sources) {
  return Object.fromEntries(ASSETS.map((asset) => [
    asset.name,
    hashContent(sources[asset.name])
  ]));
}

function checkAssets(options = {}) {
  const html = fs.readFileSync(options.htmlFile || HTML_FILE, "utf8");
  const sources = readSources(options);
  if (html !== versionAssets(html, sources)) {
    throw new Error("Asset cache key is stale. Run npm run assets:update and commit frontend/index.html.");
  }
  return getDigests(sources);
}

function updateAssets(options = {}) {
  const htmlFile = options.htmlFile || HTML_FILE;
  const html = fs.readFileSync(htmlFile, "utf8");
  const sources = readSources(options);
  const updated = versionAssets(html, sources);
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
  return { changed, digests: getDigests(sources) };
}

function formatDigests(digests) {
  return Object.entries(digests).map(([name, digest]) => `${name}=${digest}`).join(", ");
}

if (require.main === module) {
  try {
    if (process.argv.includes("--write")) {
      const result = updateAssets();
      console.log(`${result.changed ? "Updated" : "Current"} asset cache keys: ${formatDigests(result.digests)}`);
    } else {
      console.log(`Asset cache keys are current: ${formatDigests(checkAssets())}`);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = {
  HTML_FILE,
  CSS_FILE,
  METRICS_FILE,
  APP_FILE,
  ASSETS,
  checkAssets,
  hashContent,
  hashCss,
  updateAssets,
  versionAsset,
  versionAssets,
  versionStylesheet
};
