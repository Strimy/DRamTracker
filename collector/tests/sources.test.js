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

test("collectCurrentObservations uses the exact configured DRAMeXchange products", async () => {
  const observations = await collectCurrentObservations({
    fetchDramexchangeHtml: async () => makeHtml(),
    fetchDdrWatcherPayload: async () => makePayload()
  });
  assert.equal(observations.get(SERIES[0].id).source, "dramexchange");
  assert.equal(observations.get(SERIES[0].id).value, 47.729);
  assert.equal(observations.get(SERIES[1].id).source, "dramexchange");
  assert.equal(observations.get(SERIES[1].id).value, 37.4);
  assert.equal(observations.get(SERIES[2].id).source, "dramexchange");
  assert.equal(observations.get(SERIES[2].id).date, "2026-12-21");
});

test("DDR4 configuration labels its exact current product and separate history", () => {
  const config = SERIES.find((series) => series.id === "ddr4_market");
  assert.equal(config.name, "DDR4 8Gb (1Gx8) 3200");
  assert.equal(config.current.source, "dramexchange");
  assert.equal(config.current.item, "DDR4 8Gb (1Gx8) 3200");
  assert.equal(config.history.source, "ddrwatcher");
  assert.equal(config.history.series, "ddr4_chip_spot");
  assert.match(config.notice, /compare different series/);
});
