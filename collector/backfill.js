const { SERIES } = require("./src/config");
const { createData, saveData } = require("./src/data");
const { fetchDdrWatcherPayload, getDdrWatcherPoints } = require("./src/sources");

function buildBackfill(payload, updatedAt) {
  const pointsById = new Map(
    SERIES.filter((config) => config.history).map((config) => [
      config.id,
      getDdrWatcherPoints(payload, config.history.series)
    ])
  );
  return createData(pointsById, updatedAt);
}

async function backfill(options = {}) {
  const fetchPayload = options.fetchDdrWatcherPayload || fetchDdrWatcherPayload;
  const now = options.now || (() => new Date());
  const payload = await fetchPayload();
  return buildBackfill(payload, now().toISOString());
}

async function main() {
  const data = await backfill();
  saveData(data);
  const pointCount = data.series.reduce((total, series) => total + series.points.length, 0);
  console.log(`Backfilled ${pointCount} prices across ${data.series.length} series.`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { backfill, buildBackfill };
