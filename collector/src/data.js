const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { SERIES, SOURCES } = require("./config");

const DATA_FILE = path.join(__dirname, "..", "..", "frontend", "data", "prices.js");

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isValidTimestamp(value) {
  return typeof value === "string" && Number.isFinite(new Date(value).getTime());
}

function validateData(data) {
  if (!data || typeof data !== "object" || data.version !== 1 || data.currency !== "USD") {
    throw new Error("Pricing data has an invalid header");
  }
  if (!isValidTimestamp(data.updatedAt)) {
    throw new Error("Pricing data has an invalid updatedAt timestamp");
  }
  if (!data.sources || typeof data.sources !== "object" || !Array.isArray(data.series)) {
    throw new Error("Pricing data has an invalid shape");
  }

  const seriesIds = new Set();
  for (const series of data.series) {
    if (!series || typeof series.id !== "string" || seriesIds.has(series.id)) {
      throw new Error("Pricing data contains a missing or duplicate series ID");
    }
    seriesIds.add(series.id);
    for (const field of ["name", "shortName", "description", "unit", "color"]) {
      if (typeof series[field] !== "string" || series[field].length === 0) {
        throw new Error(`Series ${series.id} has an invalid ${field}`);
      }
    }
    if (series.category !== undefined && !["chips", "modules"].includes(series.category)) {
      throw new Error(`Series ${series.id} has an invalid category`);
    }
    if (!Array.isArray(series.points) || series.points.length === 0) {
      throw new Error(`Series ${series.id} has no price points`);
    }

    let previousDate = "";
    for (const point of series.points) {
      if (!point || !isValidDate(point.date)) {
        throw new Error(`Series ${series.id} contains an invalid date`);
      }
      if (point.date <= previousDate) {
        throw new Error(`Series ${series.id} dates must be unique and sorted`);
      }
      previousDate = point.date;
      if (typeof point.value !== "number" || !Number.isFinite(point.value) || point.value <= 0) {
        throw new Error(`Series ${series.id} contains an invalid price`);
      }
      if (typeof point.source !== "string" || !data.sources[point.source]) {
        throw new Error(`Series ${series.id} contains an unknown source`);
      }
      if (point.observedAt !== undefined && !isValidTimestamp(point.observedAt)) {
        throw new Error(`Series ${series.id} contains an invalid observation timestamp`);
      }
    }
  }

  return true;
}

function createData(pointsById, updatedAt) {
  const data = {
    version: 1,
    currency: "USD",
    updatedAt,
    sources: SOURCES,
    series: SERIES.filter((config) => config.history).map((config) => ({
      id: config.id,
      category: config.category,
      name: config.name,
      shortName: config.shortName,
      description: config.description,
      unit: config.unit,
      color: config.color,
      points: pointsById.get(config.id)
    }))
  };
  validateData(data);
  return data;
}

function mergePoints(existingPoints, incomingPoints) {
  const points = new Map();
  for (const point of [...existingPoints, ...incomingPoints]) {
    points.set(point.date, { ...point });
  }
  return [...points.values()].sort((left, right) => left.date.localeCompare(right.date));
}

function pointsEqual(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function serializeData(data) {
  validateData(data);
  return `window.DRAM_PRICES = ${JSON.stringify(data, null, 2)};\n`;
}

function loadData(filePath = DATA_FILE) {
  if (!fs.existsSync(filePath)) {
    return null;
  }
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(filePath, "utf8"), sandbox, { timeout: 1000 });
  const data = JSON.parse(JSON.stringify(sandbox.window.DRAM_PRICES));
  validateData(data);
  return data;
}

function saveData(data, filePath = DATA_FILE) {
  const serialized = serializeData(data);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temporaryPath, serialized, { encoding: "utf8", flag: "wx" });
    fs.renameSync(temporaryPath, filePath);
  } finally {
    if (fs.existsSync(temporaryPath)) {
      fs.unlinkSync(temporaryPath);
    }
  }
}

module.exports = {
  DATA_FILE,
  createData,
  isValidDate,
  loadData,
  mergePoints,
  pointsEqual,
  saveData,
  serializeData,
  validateData
};
