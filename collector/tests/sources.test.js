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
  assert.equal(observations.size, SERIES.length);
  assert.equal(observations.get("ddr5_udimm_16gb").value, 243.267);
  assert.equal(observations.get("ddr5_rdimm_32gb").value, 1235);
  assert.equal(observations.get("ddr4_udimm_16gb").value, 161.436);
  assert.equal(observations.get("ddr5_udimm_16gb").date, "2026-12-21");
});

test("DDR4 configuration labels its exact current product and separate history", () => {
  const config = SERIES.find((series) => series.id === "ddr4_market");
  assert.equal(config.name, "DDR4 8Gb (1Gx8) 3200");
  assert.equal(config.current.source, "dramexchange");
  assert.equal(config.current.item, "DDR4 8Gb (1Gx8) 3200");
  assert.equal(config.history.source, "ddrwatcher");
  assert.equal(config.history.series, "ddr4_chip_spot");
});

test("module configuration uses exact current products without chip history", () => {
  const modules = SERIES.filter((series) => series.category === "modules");
  assert.deepEqual(modules.map((series) => series.id), [
    "ddr5_udimm_16gb",
    "ddr5_rdimm_32gb",
    "ddr4_udimm_16gb"
  ]);
  for (const config of modules) {
    assert.equal(config.current.source, "dramexchange");
    assert.equal(config.history, undefined);
    assert.equal(config.unit, "USD / module");
  }
});
