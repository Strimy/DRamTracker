const { SERIES, SOURCES } = require("../src/config");

function makePayload() {
  return {
    labels: ["2026-12-29", "2026-12-30", "2026-12-31"],
    series: [
      { id: "ddr5_chip_spot", prices: [48.1, 48.5, 47.729] },
      { id: "ddr4_chip_spot", prices: [36.2, 36.0, 35.25] },
      { id: "gddr6_spot", prices: [12.7, 12.72, 12.731] }
    ]
  };
}

function makeHtml() {
  return `
    <html><body>
      <div>Last Update: Dec.31 2026 18:10 (GMT+8)</div>
      <table><tbody id="tb_NationalDramSpotPrice">
        <tr><td>Item</td><td>Daily High</td><td>Daily Low</td><td>Session High</td><td>Session Low</td><td>Session Average</td></tr>
        <tr><td><a>DDR5 16Gb (2Gx8) 4800/5600</a></td><td>60.00</td><td>33.50</td><td>60.00</td><td>33.50</td><td>47.729</td></tr>
        <tr><td>DDR5 16Gb (2Gx8) eTT</td><td>31.40</td><td>28.00</td><td>31.40</td><td>28.00</td><td>29.600</td></tr>
        <tr><td>DDR4 8Gb (1Gx8) 3200</td><td>58.00</td><td>23.40</td><td>58.00</td><td>23.40</td><td>37.400</td></tr>
      </tbody></table>
      <div>Last Update:Dec.21 2026    14:40 (GMT+8)</div>
      <table><tbody>
        <tr><td>GDDR5 8Gb</td><td>17.50</td><td>10.80</td><td>17.50</td><td>10.80</td><td>12.427</td></tr>
        <tr><td>GDDR6&nbsp; 8Gb</td><td>18.00</td><td>11.00</td><td>18.00</td><td>11.00</td><td>12.731</td></tr>
      </tbody></table>
      <table><tbody id="tb_ModuleSpotPrice">
        <tr><td>Item</td><td>Weekly High</td><td>Weekly Low</td><td>Session High</td><td>Session Low</td><td>Session Average</td><td>Average Change</td><td></td></tr>
        <tr><td>DDR5 UDIMM 16GB 4800/5600</td><td>276.00</td><td>225.00</td><td>276.00</td><td>225.00</td><td>243.267</td><td>-0.14 %</td><td></td></tr>
        <tr><td>DDR5 RDIMM 32GB 4800/5600</td><td>1300.00</td><td>1100.00</td><td>1300.00</td><td>1100.00</td><td>1235.000</td><td>-6.44 %</td><td></td></tr>
        <tr><td>DDR4 UDIMM 16GB 3200</td><td>175.00</td><td>150.00</td><td>175.00</td><td>150.00</td><td>161.436</td><td>-0.38 %</td><td></td></tr>
      </tbody></table>
    </body></html>
  `;
}

function makeExistingData() {
  return {
    version: 1,
    currency: "USD",
    updatedAt: "2026-12-30T12:00:00.000Z",
    sources: SOURCES,
    series: SERIES.filter((config) => config.history).map((config) => ({
      id: config.id,
      category: config.category,
      name: config.name,
      shortName: config.shortName,
      description: config.description,
      unit: config.unit,
      color: config.color,
      points: [
        { date: "2026-12-29", source: "ddrwatcher", value: 40 },
        { date: "2026-12-30", source: "ddrwatcher", value: 41 }
      ]
    }))
  };
}

module.exports = { makeExistingData, makeHtml, makePayload };
