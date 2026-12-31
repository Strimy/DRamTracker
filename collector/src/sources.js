const {
  DDRWATCHER_API_URL,
  DRAMEXCHANGE_URL,
  SERIES
} = require("./config");
const { findPriceRow } = require("./html");

async function fetchChecked(url, accept) {
  const response = await fetch(url, {
    headers: {
      accept,
      "user-agent": "DRamTracker/1.0 (+https://github.com/Strimy/DRamTracker)"
    },
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) {
    throw new Error(`Request failed for ${url}: HTTP ${response.status}`);
  }
  return response;
}

async function fetchDdrWatcherPayload() {
  const response = await fetchChecked(DDRWATCHER_API_URL, "application/json");
  return response.json();
}

async function fetchDramexchangeHtml() {
  const response = await fetchChecked(DRAMEXCHANGE_URL, "text/html");
  return response.text();
}

function getDdrWatcherPoints(payload, seriesId) {
  if (!payload || !Array.isArray(payload.labels) || !Array.isArray(payload.series)) {
    throw new Error("DDRWatcher response has an invalid shape");
  }

  const series = payload.series.find((candidate) => candidate.id === seriesId);
  if (!series || !Array.isArray(series.prices)) {
    throw new Error(`DDRWatcher series was not found: ${seriesId}`);
  }
  if (series.prices.length !== payload.labels.length) {
    throw new Error(`DDRWatcher series length does not match its labels: ${seriesId}`);
  }

  const points = [];
  for (let index = 0; index < payload.labels.length; index += 1) {
    const value = series.prices[index];
    if (value === null || value === undefined) {
      continue;
    }
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
      throw new Error(`DDRWatcher price is invalid in ${seriesId} at index ${index}`);
    }
    points.push({
      date: payload.labels[index],
      source: "ddrwatcher",
      value
    });
  }

  if (points.length === 0) {
    throw new Error(`DDRWatcher series has no prices: ${seriesId}`);
  }
  return points;
}

function getCurrentObservation(config, dramexchangeHtml, ddrWatcherPayload) {
  if (config.current.source === "dramexchange") {
    return findPriceRow(dramexchangeHtml, config.current.item);
  }
  if (config.current.source === "ddrwatcher") {
    const points = getDdrWatcherPoints(ddrWatcherPayload, config.current.series);
    return points[points.length - 1];
  }
  throw new Error(`Unsupported current source for ${config.id}: ${config.current.source}`);
}

async function collectCurrentObservations(fetchers = {}) {
  const fetchHtml = fetchers.fetchDramexchangeHtml || fetchDramexchangeHtml;
  const fetchPayload = fetchers.fetchDdrWatcherPayload || fetchDdrWatcherPayload;
  const needsHtml = SERIES.some((series) => series.current.source === "dramexchange");
  const needsPayload = SERIES.some((series) => series.current.source === "ddrwatcher");
  const [html, payload] = await Promise.all([
    needsHtml ? fetchHtml() : Promise.resolve(null),
    needsPayload ? fetchPayload() : Promise.resolve(null)
  ]);

  return new Map(
    SERIES.map((config) => [config.id, getCurrentObservation(config, html, payload)])
  );
}

module.exports = {
  collectCurrentObservations,
  fetchDdrWatcherPayload,
  fetchDramexchangeHtml,
  getCurrentObservation,
  getDdrWatcherPoints
};
