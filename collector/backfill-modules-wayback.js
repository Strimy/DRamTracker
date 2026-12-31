const { SERIES } = require("./src/config");
const {
  loadData,
  mergePoints,
  saveData,
  validateData
} = require("./src/data");
const { findPriceRow } = require("./src/html");

const CDX_ENDPOINT = "https://web.archive.org/cdx/search/cdx";
const ARCHIVE_ENDPOINT = "https://web.archive.org/web/";
const REQUEST_DELAY_MS = 1000;
// Browser headers captured from a successful Wayback Machine capture request.
// Omitted: Host (derived from the URL by fetch) and Sec-Fetch-Mode (undici
// rewrites it to "cors"; only browser navigations can send "navigate").
const WAYBACK_HEADERS = {
  "user-agent": "Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:159.0) Gecko/20100101 Firefox/159.0",
  accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "accept-language": "en-US,en;q=0.9",
  "accept-encoding": "gzip, deflate, br, zstd",
  connection: "keep-alive",
  cookie: "wb-p-SERVER=wwwb-app231",
  "upgrade-insecure-requests": "1",
  "sec-fetch-dest": "document",
  "sec-fetch-site": "none",
  "sec-fetch-user": "?1",
  priority: "u=0, i",
  te: "trailers"
};
const MODULE_CONFIGS = SERIES.filter((config) => config.category === "modules");

function delay(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function fetchText(url) {
  const response = await fetch(url, {
    headers: WAYBACK_HEADERS,
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) {
    throw new Error(`Wayback Machine request failed for ${url}: HTTP ${response.status}`);
  }
  return response.text();
}

function parseCaptureTimestamp(timestamp) {
  if (typeof timestamp !== "string" || !/^\d{14}$/.test(timestamp)) {
    throw new Error(`Invalid Wayback capture timestamp: ${timestamp}`);
  }
  const iso = `${timestamp.slice(0, 4)}-${timestamp.slice(4, 6)}-${timestamp.slice(6, 8)}T${timestamp.slice(8, 10)}:${timestamp.slice(10, 12)}:${timestamp.slice(12, 14)}.000Z`;
  const parsed = new Date(iso);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString() !== iso) {
    throw new Error(`Invalid Wayback capture timestamp: ${timestamp}`);
  }
  return parsed.toISOString();
}

function parseCdxPayload(payload) {
  if (!Array.isArray(payload)) {
    throw new Error("Wayback CDX response has an invalid shape");
  }
  if (payload.length === 0) {
    return [];
  }
  const [header, ...rows] = payload;
  if (!Array.isArray(header)) {
    throw new Error("Wayback CDX response has an invalid header");
  }
  const indexes = Object.fromEntries(header.map((name, index) => [name, index]));
  for (const field of ["timestamp", "original", "statuscode", "mimetype"]) {
    if (indexes[field] === undefined) {
      throw new Error(`Wayback CDX response is missing ${field}`);
    }
  }

  const captures = [];
  for (const row of rows) {
    if (!Array.isArray(row)) {
      throw new Error("Wayback CDX response contains an invalid row");
    }
    const capture = {
      timestamp: row[indexes.timestamp],
      original: row[indexes.original],
      statuscode: String(row[indexes.statuscode]),
      mimetype: row[indexes.mimetype]
    };
    if (capture.statuscode !== "200" || capture.mimetype !== "text/html") {
      continue;
    }
    if (typeof capture.original !== "string" || capture.original.length === 0) {
      throw new Error("Wayback CDX capture is missing its original URL");
    }
    captures.push({
      timestamp: capture.timestamp,
      original: capture.original,
      capturedAt: parseCaptureTimestamp(capture.timestamp)
    });
  }
  return captures;
}

async function fetchCaptures(year, fetchPage = fetchText) {
  const url = new URL(CDX_ENDPOINT);
  url.searchParams.set("url", "www.dramexchange.com/");
  url.searchParams.set("from", String(year));
  url.searchParams.set("to", String(year));
  url.searchParams.set("output", "json");
  url.searchParams.set("fl", "timestamp,original,statuscode,mimetype");
  url.searchParams.append("filter", "statuscode:200");
  url.searchParams.append("filter", "mimetype:text/html");

  const body = await fetchPage(url.toString());
  let payload;
  try {
    payload = JSON.parse(body);
  } catch {
    throw new Error("Wayback CDX response was not valid JSON");
  }
  return parseCdxPayload(payload).filter((capture) => (
    capture.timestamp.startsWith(String(year))
  ));
}

function selectMonthlyCaptures(captures, year) {
  const selected = new Map();
  for (const capture of captures) {
    if (!capture.timestamp.startsWith(String(year))) {
      continue;
    }
    const month = capture.timestamp.slice(0, 6);
    const current = selected.get(month);
    if (!current || capture.timestamp > current.timestamp) {
      selected.set(month, capture);
    }
  }
  return [...selected.values()].sort((left, right) => (
    left.timestamp.localeCompare(right.timestamp)
  ));
}

function getArchiveUrl(capture) {
  return `${ARCHIVE_ENDPOINT}${capture.timestamp}id_/${capture.original}`;
}

async function collectArchivedObservations(captures, options = {}) {
  const fetchPage = options.fetchPage || fetchText;
  const pause = options.pause || delay;
  const records = [];

  for (let index = 0; index < captures.length; index += 1) {
    if (index > 0) {
      await pause(REQUEST_DELAY_MS);
    }
    const capture = captures[index];
    const archiveUrl = getArchiveUrl(capture);
    const html = await fetchPage(archiveUrl);
    for (const config of MODULE_CONFIGS) {
      let observation;
      try {
        observation = findPriceRow(html, config.current.item);
      } catch (error) {
        if (!error.message.startsWith("DRAMeXchange item was not found")) {
          throw new Error(`${error.message} in Wayback capture ${archiveUrl}`);
        }
        console.warn(`Skipping missing item in Wayback capture ${archiveUrl}: ${error.message}`);
        continue;
      }
      records.push({
        configId: config.id,
        capture,
        observation: {
          ...observation,
          archiveUrl,
          capturedAt: capture.capturedAt || parseCaptureTimestamp(capture.timestamp)
        }
      });
    }
  }
  return records;
}

function compareRecords(left, right) {
  const observed = left.observation.observedAt.localeCompare(right.observation.observedAt);
  return observed || left.capture.timestamp.localeCompare(right.capture.timestamp);
}

function selectSourceMonthPoints(records, year) {
  const selected = new Map();
  for (const record of records) {
    if (!record.observation.date.startsWith(`${year}-`)) {
      continue;
    }
    const month = record.observation.date.slice(0, 7);
    const key = `${record.configId}:${month}`;
    const current = selected.get(key);
    if (!current || compareRecords(record, current) > 0) {
      selected.set(key, record);
    }
  }

  const pointsById = new Map();
  for (const record of selected.values()) {
    if (!pointsById.has(record.configId)) {
      pointsById.set(record.configId, []);
    }
    pointsById.get(record.configId).push(record.observation);
  }
  for (const points of pointsById.values()) {
    points.sort((left, right) => left.date.localeCompare(right.date));
  }
  return pointsById;
}

function mergeMonthlyBackfill(existing, pointsById, updatedAt) {
  if (!existing) {
    throw new Error("No pricing data found. Run npm run update first.");
  }
  const existingIds = new Set(existing.series.map((series) => series.id));
  for (const config of MODULE_CONFIGS) {
    if (!existingIds.has(config.id)) {
      throw new Error(`Existing pricing data is missing module series: ${config.id}`);
    }
  }

  const moduleIds = new Set(MODULE_CONFIGS.map((config) => config.id));
  const addedById = new Map(MODULE_CONFIGS.map((config) => [config.id, []]));
  const series = existing.series.map((current) => {
    if (!moduleIds.has(current.id)) {
      return current;
    }
    const existingDates = new Set(current.points.map((point) => point.date));
    const incoming = (pointsById.get(current.id) || []).filter((point) => (
      !existingDates.has(point.date)
    ));
    addedById.set(current.id, incoming);
    return {
      ...current,
      points: mergePoints(current.points, incoming)
    };
  });

  const changed = JSON.stringify(existing.series) !== JSON.stringify(series);
  const data = {
    ...existing,
    series,
    updatedAt: changed ? updatedAt : existing.updatedAt
  };
  validateData(data);
  return { changed, data, addedById };
}

function validateYear(year) {
  if (!Number.isInteger(year) || year < 2000 || year > 9999) {
    throw new Error(`Invalid backfill year: ${year}`);
  }
}

async function backfillModulesWayback(options = {}) {
  const year = options.year || new Date().getUTCFullYear();
  validateYear(year);
  const existing = options.existing === undefined
    ? loadData(options.filePath)
    : options.existing;
  if (!existing) {
    throw new Error("No pricing data found. Run npm run update first.");
  }

  const fetchPage = options.fetchPage || fetchText;
  const captures = selectMonthlyCaptures(await fetchCaptures(year, fetchPage), year);
  const records = await collectArchivedObservations(captures, {
    fetchPage,
    pause: options.pause
  });
  const pointsById = selectSourceMonthPoints(records, year);
  const now = options.now || (() => new Date());
  const result = mergeMonthlyBackfill(existing, pointsById, now().toISOString());
  return { ...result, captures, pointsById };
}

function parseArguments(argv) {
  const options = { year: new Date().getUTCFullYear(), dryRun: false, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--dry-run") {
      options.dryRun = true;
    } else if (argument === "--help" || argument === "-h") {
      options.help = true;
    } else if (argument === "--year") {
      const value = argv[index + 1];
      if (!value || !/^\d{4}$/.test(value)) {
        throw new Error("--year requires a four-digit year");
      }
      options.year = Number(value);
      index += 1;
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }
  validateYear(options.year);
  return options;
}

async function main(argv = process.argv.slice(2)) {
  const options = parseArguments(argv);
  if (options.help) {
    console.log("Usage: node collector/backfill-modules-wayback.js [--year YYYY] [--dry-run]");
    return null;
  }

  const result = await backfillModulesWayback(options);
  console.log(`Wayback captures checked: ${result.captures.map((capture) => capture.timestamp).join(", ") || "none"}`);
  for (const config of MODULE_CONFIGS) {
    const added = result.addedById.get(config.id);
    const dates = added.map((point) => point.date).join(", ");
    console.log(`${config.id}: ${added.length} new monthly points${dates ? ` (${dates})` : ""}`);
  }

  if (!result.changed) {
    console.log("No monthly module changes detected.");
  } else if (options.dryRun) {
    console.log("Dry run complete; no files were written.");
  } else {
    saveData(result.data, options.filePath);
    console.log("Updated frontend/data/prices.js.");
  }
  return result;
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = {
  ARCHIVE_ENDPOINT,
  CDX_ENDPOINT,
  MODULE_CONFIGS,
  backfillModulesWayback,
  collectArchivedObservations,
  fetchCaptures,
  getArchiveUrl,
  main,
  mergeMonthlyBackfill,
  parseArguments,
  parseCaptureTimestamp,
  parseCdxPayload,
  selectMonthlyCaptures,
  selectSourceMonthPoints,
  WAYBACK_HEADERS
};
