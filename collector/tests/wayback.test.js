const test = require("node:test");
const assert = require("node:assert/strict");
const {
  CDX_ENDPOINT,
  MODULE_CONFIGS,
  backfillModulesWayback,
  collectArchivedObservations,
  fetchCaptures,
  mergeMonthlyBackfill,
  parseArguments,
  parseCaptureTimestamp,
  parseCdxPayload,
  selectMonthlyCaptures,
  selectSourceMonthPoints
} = require("../backfill-modules-wayback");
const { makeExistingData } = require("./helpers");

function makeCapture(timestamp) {
  return {
    timestamp,
    original: "https://www.dramexchange.com/",
    capturedAt: parseCaptureTimestamp(timestamp)
  };
}

function makeArchiveHtml(label, values) {
  const rows = MODULE_CONFIGS.map((config, index) => (
    `<tr><td>${config.current.item}</td><td>1</td><td>1</td><td>1</td><td>1</td><td>${values[index]}</td></tr>`
  )).join("");
  return `<div>Last Update: ${label} (GMT+8)</div><table><tbody>${rows}</tbody></table>`;
}

function makeExisting() {
  const existing = makeExistingData();
  const values = [243.267, 1235, 161.436];
  existing.series.push(...MODULE_CONFIGS.map((config, index) => ({
    id: config.id,
    category: config.category,
    name: config.name,
    shortName: config.shortName,
    description: config.description,
    unit: config.unit,
    color: config.color,
    points: [{
      date: "2026-12-21",
      observedAt: "2026-12-21T06:40:00.000Z",
      source: "dramexchange",
      value: values[index]
    }]
  })));
  return existing;
}

function makeCdxPayload(rows) {
  return [
    ["timestamp", "original", "statuscode", "mimetype"],
    ...rows
  ];
}

test("parseCaptureTimestamp validates and converts Wayback timestamps", () => {
  assert.equal(parseCaptureTimestamp("20260102030405"), "2026-01-02T03:04:05.000Z");
  assert.throws(() => parseCaptureTimestamp("20260230000000"), /Invalid Wayback/);
  assert.throws(() => parseCaptureTimestamp("2026-01-01"), /Invalid Wayback/);
});

test("parseCdxPayload keeps successful HTML captures", () => {
  const payload = makeCdxPayload([
    ["20260101010101", "https://www.dramexchange.com/", "200", "text/html"],
    ["20260201010101", "https://www.dramexchange.com/", "302", "text/html"],
    ["20260301010101", "https://www.dramexchange.com/image.png", "200", "image/png"]
  ]);
  const captures = parseCdxPayload(payload);
  assert.equal(captures.length, 1);
  assert.deepEqual(captures[0], makeCapture("20260101010101"));
  assert.deepEqual(parseCdxPayload([]), []);
});

test("fetchCaptures builds the year-scoped CDX query", async () => {
  let requested;
  const payload = makeCdxPayload([
    ["20260101010101", "https://www.dramexchange.com/", "200", "text/html"],
    ["20270101010101", "https://www.dramexchange.com/", "200", "text/html"]
  ]);
  const captures = await fetchCaptures(2026, async (url) => {
    requested = new URL(url);
    return JSON.stringify(payload);
  });
  assert.equal(requested.origin + requested.pathname, CDX_ENDPOINT);
  assert.equal(requested.searchParams.get("url"), "www.dramexchange.com/");
  assert.equal(requested.searchParams.get("from"), "2026");
  assert.equal(requested.searchParams.get("to"), "2026");
  assert.deepEqual(requested.searchParams.getAll("filter"), ["statuscode:200", "mimetype:text/html"]);
  assert.deepEqual(captures.map((capture) => capture.timestamp), ["20260101010101"]);
});

test("selectMonthlyCaptures uses the latest capture in each month", () => {
  const captures = [
    makeCapture("20260101010101"),
    makeCapture("20260131235959"),
    makeCapture("20260215120000"),
    makeCapture("20251231235959")
  ];
  assert.deepEqual(
    selectMonthlyCaptures(captures, 2026).map((capture) => capture.timestamp),
    ["20260131235959", "20260215120000"]
  );
});

test("archived observations are limited to one per actual source month", async () => {
  const captures = [
    makeCapture("20260131235959"),
    makeCapture("20260228235959"),
    makeCapture("20260331235959"),
    makeCapture("20260430235959")
  ];
  const pages = new Map([
    ["20260131235959", makeArchiveHtml("Jan.15 2026 14:40", [100, 200, 300])],
    ["20260228235959", makeArchiveHtml("Jan.20 2026 14:40", [110, 210, 310])],
    ["20260331235959", makeArchiveHtml("Mar.10 2026 14:40", [120, 220, 320])],
    ["20260430235959", makeArchiveHtml("Dec.15 2025 14:40", [130, 230, 330])]
  ]);
  let pauses = 0;
  const records = await collectArchivedObservations(captures, {
    fetchPage: async (url) => {
      const timestamp = url.match(/\/web\/(\d{14})id_\//)[1];
      return pages.get(timestamp);
    },
    pause: async (milliseconds) => {
      assert.equal(milliseconds, 1000);
      pauses += 1;
    }
  });
  assert.equal(records.length, 12);
  assert.equal(pauses, 3);

  const pointsById = selectSourceMonthPoints(records, 2026);
  for (const [index, config] of MODULE_CONFIGS.entries()) {
    const points = pointsById.get(config.id);
    assert.deepEqual(points.map((point) => point.date), ["2026-01-20", "2026-03-10"]);
    assert.deepEqual(points.map((point) => point.value), [110 + index * 100, 120 + index * 100]);
    assert.match(points[0].archiveUrl, /20260228235959id_/);
    assert.equal(points[0].capturedAt, "2026-02-28T23:59:59.000Z");
    assert.equal(points[0].source, "dramexchange");
  }
});

test("collectArchivedObservations skips items missing from a capture", async () => {
  const captures = [
    makeCapture("20250126194208"),
    makeCapture("20250226194208")
  ];
  const partialRows = MODULE_CONFIGS.slice(1).map((config, index) => (
    `<tr><td>${config.current.item}</td><td>1</td><td>1</td><td>1</td><td>1</td><td>${200 + index * 100}</td></tr>`
  )).join("");
  const pages = new Map([
    ["20250126194208", makeArchiveHtml("Jan.15 2025 14:40", [100, 200, 300])],
    ["20250226194208", `<div>Last Update: Feb.10 2025 14:40 (GMT+8)</div><table><tbody>${partialRows}</tbody></table>`]
  ]);
  const records = await collectArchivedObservations(captures, {
    fetchPage: async (url) => pages.get(url.match(/\/web\/(\d{14})id_\//)[1]),
    pause: async () => {}
  });
  assert.equal(records.length, 2 * MODULE_CONFIGS.length - 1);
  assert.deepEqual(
    records
      .filter((record) => record.configId === MODULE_CONFIGS[0].id)
      .map((record) => record.capture.timestamp),
    ["20250126194208"]
  );
});

test("collectArchivedObservations still fails on invalid rows", async () => {
  const captures = [makeCapture("20250126194208")];
  const invalidRows = MODULE_CONFIGS.map((config) => (
    `<tr><td>${config.current.item}</td><td>1</td><td>1</td><td>1</td><td>1</td><td>-</td></tr>`
  )).join("");
  const html = `<div>Last Update: Jan.15 2025 14:40 (GMT+8)</div><table><tbody>${invalidRows}</tbody></table>`;
  await assert.rejects(
    collectArchivedObservations(captures, {
      fetchPage: async () => html,
      pause: async () => {}
    }),
    /session average is invalid.*20250126194208/
  );
});

test("mergeMonthlyBackfill preserves daily points and direct same-day observations", () => {
  const existing = makeExisting();
  const config = MODULE_CONFIGS[0];
  const current = existing.series.find((series) => series.id === config.id);
  const direct = current.points[0];
  const january = {
    date: "2026-01-15",
    observedAt: "2026-01-15T06:40:00.000Z",
    source: "dramexchange",
    value: 100,
    archiveUrl: "https://web.archive.org/web/20260131235959id_/https://www.dramexchange.com/",
    capturedAt: "2026-01-31T23:59:59.000Z"
  };
  const archivedSameDay = { ...direct, value: 999, archiveUrl: january.archiveUrl };
  const pointsById = new Map([[config.id, [january, archivedSameDay]]]);
  const chipsBefore = JSON.stringify(existing.series.filter((series) => series.category === "chips"));

  const result = mergeMonthlyBackfill(existing, pointsById, "2026-12-31T13:00:00.000Z");
  assert.equal(result.changed, true);
  assert.deepEqual(result.addedById.get(config.id), [january]);
  assert.equal(JSON.stringify(result.data.series.filter((series) => series.category === "chips")), chipsBefore);
  const merged = result.data.series.find((series) => series.id === config.id);
  assert.equal(merged.points.length, 2);
  assert.equal(merged.points[1].value, direct.value);
  assert.equal(merged.points[1].archiveUrl, undefined);

  const second = mergeMonthlyBackfill(result.data, pointsById, "2027-01-01T00:00:00.000Z");
  assert.equal(second.changed, false);
  assert.equal(second.data.updatedAt, result.data.updatedAt);
});

test("mergeMonthlyBackfill requires every module series", () => {
  const existing = makeExisting();
  existing.series = existing.series.filter((series) => series.id !== MODULE_CONFIGS[0].id);
  assert.throws(
    () => mergeMonthlyBackfill(existing, new Map(), "2026-12-31T13:00:00.000Z"),
    new RegExp(MODULE_CONFIGS[0].id)
  );
});

test("backfillModulesWayback wires CDX, snapshots, and merging without network tests", async () => {
  const payload = makeCdxPayload([
    ["20260131235959", "https://www.dramexchange.com/", "200", "text/html"],
    ["20260228235959", "https://www.dramexchange.com/", "200", "text/html"]
  ]);
  const result = await backfillModulesWayback({
    year: 2026,
    existing: makeExisting(),
    fetchPage: async (url) => {
      if (url.startsWith(CDX_ENDPOINT)) {
        return JSON.stringify(payload);
      }
      if (url.includes("20260131235959")) {
        return makeArchiveHtml("Jan.15 2026 14:40", [100, 200, 300]);
      }
      if (url.includes("20260228235959")) {
        return makeArchiveHtml("Feb.10 2026 14:40", [110, 210, 310]);
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
    pause: async () => {},
    now: () => new Date("2026-12-31T13:00:00.000Z")
  });
  assert.equal(result.changed, true);
  assert.equal(result.captures.length, 2);
  assert.equal(result.data.updatedAt, "2026-12-31T13:00:00.000Z");
  for (const config of MODULE_CONFIGS) {
    assert.equal(result.addedById.get(config.id).length, 2);
  }
});

test("parseArguments supports year, dry-run, and help", () => {
  assert.deepEqual(parseArguments(["--year", "2026", "--dry-run"]), {
    year: 2026,
    dryRun: true,
    help: false
  });
  assert.equal(parseArguments(["--help"]).help, true);
  assert.throws(() => parseArguments(["--year", "26"]), /four-digit year/);
  assert.throws(() => parseArguments(["--unknown"]), /Unknown argument/);
});
