const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const workflow = fs.readFileSync(
  path.join(__dirname, "..", "..", ".github", "workflows", "update-prices.yml"),
  "utf8"
);
const pagesWorkflow = fs.readFileSync(
  path.join(__dirname, "..", "..", ".github", "workflows", "pages.yml"),
  "utf8"
);

test("pricing workflow schedule runs six times per day", () => {
  const match = workflow.match(/- cron: "([^"]+)"/);
  assert.ok(match);
  const [minute, hour, dayOfMonth, month, dayOfWeek] = match[1].split(" ");
  assert.equal(minute, "0");
  assert.equal(hour, "*/4");
  assert.equal(dayOfMonth, "*");
  assert.equal(month, "*");
  assert.equal(dayOfWeek, "*");
  const hours = Array.from({ length: 24 }, (_, value) => value).filter((value) => value % 4 === 0);
  assert.deepEqual(hours, [0, 4, 8, 12, 16, 20]);
  assert.equal(hours.length, 6);
});

test("Pages workflow publishes the frontend directory as the site root", () => {
  assert.match(pagesWorkflow, /- vibe\/daily-pricing-data/);
  assert.match(pagesWorkflow, /workflow_dispatch:/);
  assert.match(pagesWorkflow, /pages: write/);
  assert.match(pagesWorkflow, /id-token: write/);
  assert.match(pagesWorkflow, /actions\/configure-pages@v5/);
  assert.match(pagesWorkflow, /actions\/upload-pages-artifact@v3\n\s+with:\n\s+path: frontend/);
  assert.match(pagesWorkflow, /actions\/deploy-pages@v4/);
});

test("Pages workflow avoids pull-request deployments and supports SHA-256", () => {
  const triggers = pagesWorkflow.split("permissions:")[0];
  assert.doesNotMatch(triggers, /pull_request:/);
  assert.match(pagesWorkflow, /GIT_CONFIG_VALUE_0: sha256/);
  assert.match(pagesWorkflow, /group: pages/);
  assert.match(pagesWorkflow, /cancel-in-progress: false/);
});
