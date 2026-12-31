const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { getMetrics, shiftDate } = require("../metrics.js");

const dataPath = path.join(__dirname, "..", "data", "prices.js");
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(dataPath, "utf8"), sandbox);
const data = sandbox.window.DRAM_PRICES;

test("generated data contains every chip series with usable recent history", () => {
  assert.equal(data.version, 1);
  assert.equal(data.currency, "USD");
  const chips = data.series.filter((series) => series.category === "chips");
  assert.deepEqual(Array.from(chips, (series) => series.id), [
    "ddr5_16gb",
    "ddr4_market",
    "gddr6_8gb"
  ]);

  for (const series of chips) {
    assert.ok(series.points.length >= 30, `${series.id} has enough backfill`);
    const metrics = getMetrics(series.points);
    assert.ok(metrics.day, `${series.id} has a 24-hour change`);
    assert.ok(metrics.week, `${series.id} has a 7-day change`);
    assert.ok(metrics.month, `${series.id} has a 31-day change`);
  }
});

test("generated 1-year indicators use the target baseline or first available point", () => {
  for (const series of data.series) {
    const current = getMetrics(series.points);
    const target = shiftDate(current.latest.date, -365);
    const expectedBaseline = [...series.points].reverse().find((point) => point.date <= target)
      || series.points[0];
    if (expectedBaseline.date === current.latest.date) {
      assert.equal(current.year, null, `${series.id} has no distinct baseline`);
    } else {
      assert.ok(current.year, `${series.id} has a 1-year change`);
      assert.equal(current.year.baselineDate, expectedBaseline.date);
    }
  }
});

test("generated data preserves source attribution", () => {
  for (const series of data.series) {
    for (const point of series.points) {
      assert.ok(data.sources[point.source], `${series.id} has a known source`);
    }
  }
  const ddr5 = data.series.find((series) => series.id === "ddr5_16gb");
  const gddr6 = data.series.find((series) => series.id === "gddr6_8gb");
  assert.ok(ddr5.points.some((point) => point.source === "dramexchange"));
  assert.ok(gddr6.points.some((point) => point.source === "dramexchange"));
});

test("module series contain only their own direct observations", () => {
  const modules = data.series.filter((series) => series.category === "modules");
  assert.deepEqual(Array.from(modules, (series) => series.id), [
    "ddr5_udimm_16gb",
    "ddr5_rdimm_32gb",
    "ddr4_udimm_16gb"
  ]);
  for (const series of modules) {
    assert.equal(series.unit, "USD / module");
    assert.ok(series.points.length >= 1);
    assert.ok(series.points.every((point) => point.source === "dramexchange"));
    if (series.points.length === 1) {
      const metrics = getMetrics(series.points);
      assert.equal(metrics.day, null);
      assert.equal(metrics.week, null);
      assert.equal(metrics.month, null);
    }
  }
});

test("DDR4 uses its exact current product with the standard source layout", () => {
  const series = data.series.find((candidate) => candidate.id === "ddr4_market");
  const latest = series.points[series.points.length - 1];
  assert.equal(series.name, "DDR4 8Gb (1Gx8) 3200");
  assert.equal(series.description, "DDR4 8Gb (1Gx8) 3200");
  assert.equal(latest.source, "dramexchange");
  assert.ok(series.points.slice(0, -1).some((point) => point.source === "ddrwatcher"));
  assert.equal(series.notice, undefined);
});
