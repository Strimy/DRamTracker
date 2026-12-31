const test = require("node:test");
const assert = require("node:assert/strict");
const {
  cleanText,
  findPriceRow,
  parseLastUpdate,
  parseRows
} = require("../src/html");
const { makeHtml } = require("./helpers");

test("parseRows extracts text cells and decodes entities", () => {
  const rows = parseRows(makeHtml());
  assert.equal(rows.length, 10);
  assert.equal(rows[4].cells[0], "GDDR5 8Gb");
  assert.equal(rows[5].cells[0], "GDDR6 8Gb");
  assert.equal(cleanText("DDR3 &amp; DDR4&nbsp;"), "DDR3 & DDR4");
});

test("findPriceRow reads the exact item session average", () => {
  const observation = findPriceRow(makeHtml(), "DDR5 16Gb (2Gx8) 4800/5600");
  assert.deepEqual(observation, {
    date: "2026-12-31",
    observedAt: "2026-12-31T10:10:00.000Z",
    source: "dramexchange",
    value: 47.729
  });
});

test("findPriceRow reads the exact DDR4 8Gb line", () => {
  const observation = findPriceRow(makeHtml(), "DDR4 8Gb (1Gx8) 3200");
  assert.equal(observation.value, 37.4);
  assert.equal(observation.source, "dramexchange");
  assert.equal(observation.date, "2026-12-31");
});

test("findPriceRow reads exact module session averages", () => {
  const observation = findPriceRow(makeHtml(), "DDR5 UDIMM 16GB 4800/5600");
  assert.deepEqual(observation, {
    date: "2026-12-21",
    observedAt: "2026-12-21T06:40:00.000Z",
    source: "dramexchange",
    value: 243.267
  });
});

test("findPriceRow normalizes whitespace without matching another product", () => {
  const observation = findPriceRow(makeHtml(), "GDDR6 8Gb");
  assert.equal(observation.value, 12.731);
  assert.equal(observation.date, "2026-12-21");
  assert.equal(observation.observedAt, "2026-12-21T06:40:00.000Z");
  assert.throws(() => findPriceRow(makeHtml(), "DDR5 16Gb"), /was not found/);
});

test("parseLastUpdate converts GMT+8 across a UTC date boundary", () => {
  assert.equal(
    parseLastUpdate("Last Update: Jan.1 2027 02:30 (GMT+8)"),
    "2026-12-31T18:30:00.000Z"
  );
});

test("parseLastUpdate rejects missing and invalid timestamps", () => {
  assert.throws(() => parseLastUpdate("no timestamp"), /was not found/);
  assert.throws(() => parseLastUpdate("Last Update: Feb.30 2026 10:00 (GMT+8)"), /Invalid/);
});
