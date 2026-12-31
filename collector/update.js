const { SERIES, getSeriesConfig } = require("./src/config");
const {
  loadData,
  mergePoints,
  saveData,
  validateData
} = require("./src/data");
const { collectCurrentObservations } = require("./src/sources");

function updateData(existing, observations, updatedAt) {
  if (!existing) {
    throw new Error("No pricing data found. Run npm run backfill first.");
  }

  const existingById = new Map(existing.series.map((series) => [series.id, series]));
  for (const current of existing.series) {
    getSeriesConfig(current.id);
  }
  for (const config of SERIES) {
    if (config.history && !existingById.has(config.id)) {
      throw new Error(`Existing pricing data is missing series: ${config.id}`);
    }
  }

  const series = SERIES.map((config) => {
    const current = existingById.get(config.id);
    const observation = observations.get(config.id);
    if (!observation) {
      throw new Error(`No current observation was collected for ${config.id}`);
    }
    return {
      id: config.id,
      category: config.category,
      name: config.name,
      shortName: config.shortName,
      description: config.description,
      unit: config.unit,
      color: config.color,
      points: mergePoints(current ? current.points : [], [observation])
    };
  });

  const changed = JSON.stringify(existing.series) !== JSON.stringify(series);
  const data = {
    ...existing,
    series,
    updatedAt: changed ? updatedAt : existing.updatedAt
  };
  validateData(data);
  return { changed, data };
}

async function update(options = {}) {
  const existing = options.existing === undefined
    ? loadData(options.filePath)
    : options.existing;
  const observations = options.observations || await collectCurrentObservations(options.fetchers);
  const now = options.now || (() => new Date());
  const result = updateData(existing, observations, now().toISOString());
  return { ...result, observations };
}

async function main() {
  const result = await update();
  if (!result.changed) {
    console.log("No price changes detected.");
    return;
  }

  saveData(result.data);
  for (const series of result.data.series) {
    const latest = series.points[series.points.length - 1];
    console.log(`${series.id}: ${latest.date} $${latest.value} (${latest.source})`);
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { update, updateData };
