const SOURCES = {
  dramexchange: {
    name: "DRAMeXchange",
    url: "https://www.dramexchange.com/"
  },
  ddrwatcher: {
    name: "DDRWatcher",
    url: "https://ddrwatcher.com/"
  }
};

const SERIES = [
  {
    id: "ddr5_16gb",
    name: "DDR5 16Gb",
    shortName: "DDR5",
    description: "DDR5 16Gb (2Gx8) 4800/5600",
    unit: "USD / chip",
    color: "#72dfc0",
    history: { source: "ddrwatcher", series: "ddr5_chip_spot" },
    current: { source: "dramexchange", item: "DDR5 16Gb (2Gx8) 4800/5600" }
  },
  {
    id: "ddr4_market",
    name: "DDR4 8Gb (1Gx8) 3200",
    shortName: "DDR4",
    description: "Current: exact DRAMeXchange product · Older history: DDRWatcher market series",
    unit: "USD / chip",
    color: "#9baef8",
    notice: "Mixed history: current = exact DRAMeXchange DDR4 8Gb (1Gx8) 3200; older points = DDRWatcher market series. Changes across that boundary compare different series.",
    history: { source: "ddrwatcher", series: "ddr4_chip_spot" },
    current: { source: "dramexchange", item: "DDR4 8Gb (1Gx8) 3200" }
  },
  {
    id: "gddr6_8gb",
    name: "GDDR6 8Gb",
    shortName: "GDDR6",
    description: "GDDR6 8Gb graphics memory",
    unit: "USD / chip",
    color: "#f3b75f",
    history: { source: "ddrwatcher", series: "gddr6_spot" },
    current: { source: "dramexchange", item: "GDDR6 8Gb" }
  }
];

const DDRWATCHER_API_URL = "https://ddrwatcher.com/api/series?cadence=daily";
const DRAMEXCHANGE_URL = SOURCES.dramexchange.url;

function getSeriesConfig(id) {
  const config = SERIES.find((series) => series.id === id);
  if (!config) {
    throw new Error(`Unknown series: ${id}`);
  }
  return config;
}

module.exports = {
  DDRWATCHER_API_URL,
  DRAMEXCHANGE_URL,
  SERIES,
  SOURCES,
  getSeriesConfig
};
