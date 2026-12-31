(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.DramMetrics = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function normalizePoints(points) {
    if (!Array.isArray(points)) {
      return [];
    }
    return points
      .filter((point) => point && typeof point.date === "string" && Number.isFinite(point.value))
      .map((point) => ({ ...point }))
      .sort((left, right) => left.date.localeCompare(right.date));
  }

  function shiftDate(value, days) {
    const date = new Date(`${value}T00:00:00Z`);
    if (!Number.isFinite(date.getTime())) {
      throw new Error(`Invalid date: ${value}`);
    }
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }

  function getChange(points, days, useFirstAvailable = false) {
    const normalized = normalizePoints(points);
    if (!Number.isFinite(days) || days <= 0 || normalized.length < 2) {
      return null;
    }

    const latest = normalized[normalized.length - 1];
    let baseline = null;
    if (days === 1) {
      baseline = normalized[normalized.length - 2];
    } else {
      const target = shiftDate(latest.date, -days);
      for (let index = normalized.length - 2; index >= 0; index -= 1) {
        if (normalized[index].date <= target) {
          baseline = normalized[index];
          break;
        }
      }
    }

    if (!baseline && useFirstAvailable) {
      baseline = normalized[0];
    }

    if (!baseline || baseline.date === latest.date || baseline.value === 0) {
      return null;
    }

    const absolute = latest.value - baseline.value;
    return {
      absolute,
      baselineDate: baseline.date,
      baselineValue: baseline.value,
      latestDate: latest.date,
      latestValue: latest.value,
      percent: absolute / baseline.value * 100
    };
  }

  function getMetrics(points) {
    const normalized = normalizePoints(points);
    return {
      latest: normalized[normalized.length - 1] || null,
      day: getChange(normalized, 1),
      week: getChange(normalized, 7),
      month: getChange(normalized, 31),
      year: getChange(normalized, 365, true)
    };
  }

  function getCategory(series) {
    return series && series.category === "modules" ? "modules" : "chips";
  }

  function filterByCategory(series, category) {
    if (!Array.isArray(series)) {
      return [];
    }
    return series.filter((candidate) => getCategory(candidate) === category);
  }

  function filterByRange(points, range) {
    const normalized = normalizePoints(points);
    if (range === "all") {
      return normalized;
    }
    const days = Number(range);
    if (!Number.isFinite(days) || days <= 0 || normalized.length === 0) {
      throw new Error(`Invalid chart range: ${range}`);
    }
    const latest = normalized[normalized.length - 1];
    const cutoff = shiftDate(latest.date, -days);
    return normalized.filter((point) => point.date >= cutoff);
  }

  function formatPrice(value) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 3
    }).format(value);
  }

  function formatPercent(change) {
    if (!change) {
      return "—";
    }
    const sign = change.percent > 0 ? "+" : "";
    return `${sign}${change.percent.toFixed(2)}%`;
  }

  function formatAbsolute(change) {
    if (!change) {
      return "—";
    }
    const sign = change.absolute > 0 ? "+" : "";
    return `${sign}${formatPrice(change.absolute)}`;
  }

  return {
    filterByCategory,
    filterByRange,
    formatAbsolute,
    formatPercent,
    formatPrice,
    getCategory,
    getChange,
    getMetrics,
    normalizePoints,
    shiftDate
  };
});
