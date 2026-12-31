const test = require("node:test");
const assert = require("node:assert/strict");
const { SERIES } = require("../src/config");
const {
  collectCurrentObservations,
  getDdrWatcherPoints
} = require("../src/sources");
const { makeHtml, makePayload } = require("./helpers");

test("getDdrWatcherPoints maps labels to priced observations", () => {
  const points = getDdrWatcherPoints(makePayload(), "ddr5_chip_spot");
  assert.equal(points.length, 3);
  assert.deepEqual(points[2], {
    date: "2026-12-31",
    source: "ddrwatcher",
    value: 47.729
  });
});

test("getDdrWatcherPoints skips null prices and rejects invalid payloads", () => {
  const payload = makePayload();
  payload.series[0].prices[1] = null;
  assert.equal(getDdrWatcherPoints(payload, "ddr5_chip_spot").length, 2);
  payload.series[0].prices.pop();
  assert.throws(() => getDdrWatcherPoints(payload, "ddr5_chip_spot"), /length/);
  assert.throws(() => getDdrWatcherPoints(payload, "missing"), /was not found/);
});

test("collectCurrentObservations uses each configured current source", async () => {
  const observations = await collectCurrentObservations({
    fetchDramexchangeHtml: async () => makeHtml(),
    fetchDdrWatcherPayload: async () => makePayload()
  });
  assert.equal(observations.get(SERIES[0].id).source, "dramexchange");
  assert.equal(observations.get(SERIES[0].id).value, 47.729);
  assert.equal(observations.get(SERIES[1].id).source, "ddrwatcher");
  assert.equal(observations.get(SERIES[1].id).value, 35.25);
  assert.equal(observations.get(SERIES[2].id).source, "dramexchange");
  assert.equal(observations.get(SERIES[2].id).date, "2026-12-21");
});
