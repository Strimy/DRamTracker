const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const workflow = fs.readFileSync(
  path.join(__dirname, "..", "..", ".github", "workflows", "update-prices.yml"),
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
