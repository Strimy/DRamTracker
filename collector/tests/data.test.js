const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  createData,
  loadData,
  mergePoints,
  saveData,
  validateData
} = require("../src/data");
const { buildBackfill } = require("../backfill");
const { makePayload } = require("./helpers");

test("buildBackfill creates every configured history series", () => {
  const data = buildBackfill(makePayload(), "2026-12-31T12:00:00.000Z");
  assert.equal(data.series.length, 3);
  assert.equal(data.series[0].points.length, 3);
  assert.ok(data.series.every((series) => series.category === "chips"));
  assert.equal(validateData(data), true);
});

test("mergePoints sorts dates and replaces same-day observations", () => {
  const merged = mergePoints(
    [{ date: "2026-12-30", source: "ddrwatcher", value: 10 }],
    [
      { date: "2026-12-31", source: "dramexchange", value: 12 },
      { date: "2026-12-30", source: "dramexchange", value: 11 }
    ]
  );
  assert.deepEqual(merged, [
    { date: "2026-12-30", source: "dramexchange", value: 11 },
    { date: "2026-12-31", source: "dramexchange", value: 12 }
  ]);
});

test("saveData and loadData round-trip the JavaScript data file", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "dram-tracker-"));
  const filePath = path.join(directory, "prices.js");
  const data = buildBackfill(makePayload(), "2026-12-31T12:00:00.000Z");
  try {
    saveData(data, filePath);
    assert.match(fs.readFileSync(filePath, "utf8"), /^window\.DRAM_PRICES = /);
    assert.deepEqual(loadData(filePath), data);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("validateData rejects invalid prices and unsorted dates", () => {
  const data = buildBackfill(makePayload(), "2026-12-31T12:00:00.000Z");
  data.series[0].points[0].value = -1;
  assert.throws(() => validateData(data), /invalid price/);

  const unsorted = buildBackfill(makePayload(), "2026-12-31T12:00:00.000Z");
  unsorted.series[0].points.reverse();
  assert.throws(() => validateData(unsorted), /unique and sorted/);
});

test("createData rejects a missing series", () => {
  assert.throws(
    () => createData(new Map(), "2026-12-31T12:00:00.000Z"),
    /no price points/
  );
});

test("validateData rejects unknown categories", () => {
  const data = buildBackfill(makePayload(), "2026-12-31T12:00:00.000Z");
  data.series[0].category = "unknown";
  assert.throws(() => validateData(data), /invalid category/);
});
