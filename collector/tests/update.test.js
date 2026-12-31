const test = require("node:test");
const assert = require("node:assert/strict");
const { SERIES } = require("../src/config");
const { update, updateData } = require("../update");
const { collectCurrentObservations } = require("../src/sources");
const { makeExistingData, makeHtml, makePayload } = require("./helpers");

async function makeObservations() {
  return collectCurrentObservations({
    fetchDramexchangeHtml: async () => makeHtml(),
    fetchDdrWatcherPayload: async () => makePayload()
  });
}

test("updateData merges chip prices and adds current-only module series", async () => {
  const existing = makeExistingData();
  const observations = await makeObservations();
  const result = updateData(existing, observations, "2026-12-31T12:00:00.000Z");
  assert.equal(result.changed, true);
  assert.equal(result.data.updatedAt, "2026-12-31T12:00:00.000Z");
  assert.equal(result.data.series[0].points.length, 3);
  assert.equal(result.data.series[0].points[2].value, 47.729);
  assert.equal(result.data.series[1].points[2].value, 37.4);
  assert.equal(result.data.series[1].points[2].source, "dramexchange");
  assert.equal(result.data.series[2].points[0].date, "2026-12-21");
  const modules = result.data.series.filter((series) => series.category === "modules");
  assert.equal(modules.length, 3);
  assert.ok(modules.every((series) => series.points.length === 1));
  assert.equal(modules[0].points[0].value, 243.267);
  assert.equal(modules[0].points[0].source, "dramexchange");
});

test("updateData replaces a same-day backfill with the direct source", async () => {
  const existing = makeExistingData();
  existing.series[0].points.push({ date: "2026-12-31", source: "ddrwatcher", value: 47.7 });
  const observations = await makeObservations();
  const result = updateData(existing, observations, "2026-12-31T12:00:00.000Z");
  const points = result.data.series[0].points;
  assert.equal(points.length, 3);
  assert.equal(points[2].source, "dramexchange");
  assert.equal(points[2].value, 47.729);
});

test("updateData preserves updatedAt for a no-op run", async () => {
  const existing = makeExistingData();
  const observations = await makeObservations();
  const first = updateData(existing, observations, "2026-12-31T12:00:00.000Z");
  const second = updateData(first.data, observations, "2027-01-01T12:00:00.000Z");
  assert.equal(second.changed, false);
  assert.equal(second.data.updatedAt, "2026-12-31T12:00:00.000Z");
});

test("update collects observations and requires an existing data file", async () => {
  const observations = await makeObservations();
  const result = await update({
    existing: makeExistingData(),
    observations,
    now: () => new Date("2026-12-31T12:00:00.000Z")
  });
  assert.equal(result.changed, true);
  await assert.rejects(() => update({ existing: null, observations }), /backfill first/);
});

test("updateData rejects missing configured series", async () => {
  const existing = makeExistingData();
  existing.series.pop();
  const observations = await makeObservations();
  assert.throws(
    () => updateData(existing, observations, "2026-12-31T12:00:00.000Z"),
    new RegExp(SERIES[2].id)
  );
});
