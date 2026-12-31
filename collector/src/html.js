const MONTHS = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11
};

function decodeHtml(value) {
  const named = {
    amp: "&",
    apos: "'",
    gt: ">",
    lt: "<",
    nbsp: " ",
    quot: '"'
  };

  return value.replace(/&(#x[\da-f]+|#\d+|amp|apos|gt|lt|nbsp|quot);/gi, (match, entity) => {
    if (entity[0] !== "#") {
      return named[entity.toLowerCase()];
    }

    const hexadecimal = entity[1].toLowerCase() === "x";
    const codePoint = Number.parseInt(entity.slice(hexadecimal ? 2 : 1), hexadecimal ? 16 : 10);
    if (!Number.isFinite(codePoint) || codePoint < 0 || codePoint > 0x10ffff) {
      return match;
    }
    return String.fromCodePoint(codePoint);
  });
}

function cleanText(fragment) {
  return decodeHtml(fragment.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

function normalizeItem(value) {
  return cleanText(value).toLowerCase();
}

function parseRows(html) {
  const rows = [];
  const rowPattern = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let rowMatch;

  while ((rowMatch = rowPattern.exec(html)) !== null) {
    const cells = [];
    const cellPattern = /<t([dh])\b[^>]*>([\s\S]*?)<\/t\1>/gi;
    let cellMatch;
    while ((cellMatch = cellPattern.exec(rowMatch[1])) !== null) {
      cells.push(cleanText(cellMatch[2]));
    }
    if (cells.length > 0) {
      rows.push({ cells, index: rowMatch.index });
    }
  }

  return rows;
}

function parseLastUpdate(prefix) {
  const pattern = /Last\s*Update:\s*([A-Za-z]{3,9})\.?\s*(\d{1,2})(?:\s*,)?\s*(\d{4})\s*(\d{1,2}):(\d{2})\s*\(GMT\+8\)/gi;
  let match;
  let latest = null;

  while ((match = pattern.exec(prefix)) !== null) {
    latest = match;
  }

  if (!latest) {
    throw new Error("DRAMeXchange source timestamp was not found");
  }

  const month = MONTHS[latest[1].slice(0, 3).toLowerCase()];
  const day = Number(latest[2]);
  const year = Number(latest[3]);
  const hour = Number(latest[4]);
  const minute = Number(latest[5]);
  if (month === undefined || hour > 23 || minute > 59) {
    throw new Error(`Invalid DRAMeXchange source timestamp: ${latest[0]}`);
  }

  const localTime = new Date(Date.UTC(year, month, day, hour, minute));
  if (
    localTime.getUTCFullYear() !== year ||
    localTime.getUTCMonth() !== month ||
    localTime.getUTCDate() !== day
  ) {
    throw new Error(`Invalid DRAMeXchange source timestamp: ${latest[0]}`);
  }

  return new Date(localTime.getTime() - 8 * 60 * 60 * 1000).toISOString();
}

function findPriceRow(html, item) {
  const expected = normalizeItem(item);
  const row = parseRows(html).find((candidate) => normalizeItem(candidate.cells[0]) === expected);
  if (!row) {
    throw new Error(`DRAMeXchange item was not found: ${item}`);
  }
  if (row.cells.length < 6 || !/^\d+(?:\.\d+)?$/.test(row.cells[5])) {
    throw new Error(`DRAMeXchange session average is invalid for: ${item}`);
  }

  const value = Number(row.cells[5]);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`DRAMeXchange session average is invalid for: ${item}`);
  }

  const observedAt = parseLastUpdate(html.slice(0, row.index));
  return {
    date: observedAt.slice(0, 10),
    observedAt,
    source: "dramexchange",
    value
  };
}

module.exports = {
  cleanText,
  findPriceRow,
  normalizeItem,
  parseLastUpdate,
  parseRows
};
