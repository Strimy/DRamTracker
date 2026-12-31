const test = require("node:test");
const assert = require("node:assert/strict");
const {
  filterByCategory,
  filterByRange,
  formatAbsolute,
  formatPercent,
  getCategory,
  getChange,
  getMetrics,
  shiftDate
} = require("../metrics.js");

const points = [
  { date: "2026-01-01", value: 100 },
  { date: "2026-01-05", value: 110 },
  { date: "2026-01-08", value: 99 },
  { date: "2026-01-15", value: 132 },
  { date: "2026-02-01", value: 120 }
];

test("24-hour change uses the prior observation", () => {
  const change = getChange(points, 1);
  assert.equal(change.baselineDate, "2026-01-15");
  assert.equal(change.latestDate, "2026-02-01");
  assert.equal(change.absolute, -12);
  assert.ok(Math.abs(change.percent - -9.090909) < 0.0001);
});

test("7-day and 30-day changes use the latest observation on or before the target", () => {
  const week = getChange(points, 7);
  const month = getChange(points, 30);
  assert.equal(week.baselineDate, "2026-01-15");
  assert.equal(month.baselineDate, "2026-01-01");
  assert.equal(month.percent, 20);
});

test("getMetrics uses an actual 31-day baseline for the month indicator", () => {
  const monthlyPoints = [
    { date: "2026-01-01", value: 100 },
    { date: "2026-01-02", value: 105 },
    { date: "2026-02-01", value: 120 }
  ];
  const current = getMetrics(monthlyPoints);
  assert.equal(current.month.baselineDate, "2026-01-01");
  assert.equal(current.month.percent, 20);
  assert.equal(getChange(monthlyPoints, 30).baselineDate, "2026-01-02");
});

test("1-year change uses the latest observation on or before the 365-day target", () => {
  const yearlyPoints = [
    { date: "2025-01-01", value: 100 },
    { date: "2025-12-30", value: 105 },
    { date: "2025-12-31", value: 110 },
    { date: "2026-12-31", value: 150 }
  ];
  const current = getMetrics(yearlyPoints);
  assert.equal(current.year.baselineDate, "2025-12-31");
  assert.equal(current.year.latestDate, "2026-12-31");
  assert.equal(current.year.absolute, 40);
  assert.ok(Math.abs(current.year.percent - 36.363636) < 0.0001);
});

test("1-year change falls back to the first available observation", () => {
  const current = getMetrics(points);
  assert.equal(getChange(points, 365), null);
  assert.equal(getChange(points, 365, true).baselineDate, "2026-01-01");
  assert.equal(current.year.baselineDate, "2026-01-01");
  assert.equal(current.year.latestDate, "2026-02-01");
  assert.equal(current.year.percent, 20);
});

test("changes are null when history is insufficient", () => {
  assert.equal(getChange([points[0]], 1), null);
  assert.equal(getChange(points.slice(0, 2), 30), null);
  assert.equal(getChange(points, 365), null);
  assert.equal(getMetrics([points[0]]).year, null);
  assert.equal(getMetrics([]).latest, null);
  assert.equal(getMetrics([]).year, null);
});

test("category helpers separate modules and treat legacy series as chips", () => {
  const series = [
    { id: "legacy" },
    { id: "chip", category: "chips" },
    { id: "module", category: "modules" }
  ];
  assert.equal(getCategory(series[0]), "chips");
  assert.deepEqual(filterByCategory(series, "chips").map((item) => item.id), ["legacy", "chip"]);
  assert.deepEqual(filterByCategory(series, "modules").map((item) => item.id), ["module"]);
  assert.deepEqual(filterByCategory(null, "chips"), []);
});

test("filterByRange applies a calendar-day cutoff", () => {
  assert.deepEqual(filterByRange(points, 30).map((point) => point.date), [
    "2026-01-05",
    "2026-01-08",
    "2026-01-15",
    "2026-02-01"
  ]);
  assert.equal(filterByRange(points, "all").length, points.length);
  assert.throws(() => filterByRange(points, 0), /Invalid chart range/);
});

test("date and display helpers handle signs and month boundaries", () => {
  assert.equal(shiftDate("2026-03-01", -1), "2026-02-28");
  assert.equal(formatPercent(getChange(points, 1)), "-9.09%");
  assert.equal(formatAbsolute(getChange(points, 1)), "-$12.00");
  assert.equal(formatPercent(null), "—");
});
