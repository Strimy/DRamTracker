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
    category: "chips",
    name: "DDR5 16Gb",
    shortName: "DDR5",
    description: "DDR5 16Gb (2Gx8) 4800/5600",
    unit: "USD / chip",
    color: "#72dfc0",
    history: { source: "ddrwatcher", series: "ddr5_chip_spot" },
    current: {
      source: "dramexchange",
      item: "DDR5 16Gb (2Gx8) 4800/5600",
      aliases: ["DDR5 16G (2Gx8) 4800/5600"]
    }
  },
  {
    id: "ddr4_market",
    category: "chips",
    name: "DDR4 8Gb (1Gx8) 3200",
    shortName: "DDR4",
    description: "DDR4 8Gb (1Gx8) 3200",
    unit: "USD / chip",
    color: "#9baef8",
    history: { source: "ddrwatcher", series: "ddr4_chip_spot" },
    current: { source: "dramexchange", item: "DDR4 8Gb (1Gx8) 3200" }
  },
  {
    id: "gddr6_8gb",
    category: "chips",
    name: "GDDR6 8Gb",
    shortName: "GDDR6",
    description: "GDDR6 8Gb graphics memory",
    unit: "USD / chip",
    color: "#f3b75f",
    history: { source: "ddrwatcher", series: "gddr6_spot" },
    current: { source: "dramexchange", item: "GDDR6 8Gb" }
  },
  {
    id: "ddr5_udimm_16gb",
    category: "modules",
    name: "DDR5 UDIMM 16GB",
    shortName: "DDR5 UDIMM",
    description: "DDR5 UDIMM 16GB 4800/5600",
    unit: "USD / module",
    color: "#72dfc0",
    current: { source: "dramexchange", item: "DDR5 UDIMM 16GB 4800/5600" }
  },
  {
    id: "ddr5_rdimm_32gb",
    category: "modules",
    name: "DDR5 RDIMM 32GB",
    shortName: "DDR5 RDIMM",
    description: "DDR5 RDIMM 32GB 4800/5600",
    unit: "USD / module",
    color: "#f3b75f",
    current: { source: "dramexchange", item: "DDR5 RDIMM 32GB 4800/5600" }
  },
  {
    id: "ddr4_udimm_16gb",
    category: "modules",
    name: "DDR4 UDIMM 16GB",
    shortName: "DDR4 UDIMM",
    description: "DDR4 UDIMM 16GB 3200",
    unit: "USD / module",
    color: "#9baef8",
    current: { source: "dramexchange", item: "DDR4 UDIMM 16GB 3200" }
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
