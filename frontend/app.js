(function () {
  const data = window.DRAM_PRICES;
  const metrics = window.DramMetrics;
  const svgNamespace = "http://www.w3.org/2000/svg";
  const chartSize = { width: 960, height: 360, top: 24, right: 26, bottom: 46, left: 76 };
  const categories = [
    { id: "chips", label: "Chips" },
    { id: "modules", label: "Modules" }
  ];
  const state = { range: "all", selectedId: null, category: "chips" };

  const elements = {
    chartDescription: document.getElementById("chart-description"),
    chartEmpty: document.getElementById("chart-empty"),
    chartPrice: document.getElementById("chart-price"),
    chartSource: document.getElementById("chart-source"),
    chartTitle: document.getElementById("chart-title"),
    chartTooltip: document.getElementById("chart-tooltip"),
    chartUnit: document.getElementById("chart-unit"),
    chartWrap: document.getElementById("chart-wrap"),
    coverage: document.getElementById("data-coverage"),
    historyBody: document.getElementById("history-body"),
    lastUpdated: document.getElementById("last-updated"),
    marketPanel: document.getElementById("market-panel"),
    marketTabs: document.getElementById("market-tabs"),
    rangeSelector: document.getElementById("range-selector"),
    seriesCards: document.getElementById("series-cards"),
    svg: document.getElementById("price-chart")
  };

  function makeElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) {
      element.className = className;
    }
    if (text !== undefined) {
      element.textContent = text;
    }
    return element;
  }

  function makeSvg(tag, attributes = {}, text) {
    const element = document.createElementNS(svgNamespace, tag);
    for (const [name, value] of Object.entries(attributes)) {
      element.setAttribute(name, String(value));
    }
    if (text !== undefined) {
      element.textContent = text;
    }
    return element;
  }

  function formatDate(value, includeYear = true) {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: includeYear ? "numeric" : undefined,
      timeZone: "UTC"
    }).format(new Date(`${value}T00:00:00Z`));
  }

  function formatTimestamp(value) {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
      timeZoneName: "short"
    }).format(new Date(value));
  }

  function trendClass(change) {
    if (!change || change.percent === 0) {
      return "trend-neutral";
    }
    return change.percent > 0 ? "trend-rise" : "trend-fall";
  }

  function visibleSeries() {
    return metrics.filterByCategory(data.series, state.category);
  }

  function selectedSeries() {
    const series = visibleSeries();
    return series.find((candidate) => candidate.id === state.selectedId) || series[0];
  }

  function selectCategory(category) {
    if (category === state.category) {
      return;
    }
    state.category = category;
    state.selectedId = visibleSeries()[0].id;
    if (category === "modules") {
      state.range = "all";
    }
    renderAll();
  }

  function renderTabs() {
    elements.marketTabs.replaceChildren();
    const available = new Set(data.series.map((series) => metrics.getCategory(series)));
    for (const category of categories) {
      if (!available.has(category.id)) {
        continue;
      }
      const button = makeElement("button", "market-tab", category.label);
      button.type = "button";
      button.id = `market-tab-${category.id}`;
      button.dataset.category = category.id;
      button.tabIndex = category.id === state.category ? 0 : -1;
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", String(category.id === state.category));
      button.setAttribute("aria-controls", "market-panel");
      elements.marketTabs.append(button);
    }
    elements.marketTabs.hidden = elements.marketTabs.children.length < 2;
    elements.marketPanel.setAttribute(
      "aria-labelledby",
      elements.marketTabs.hidden ? "overview-title" : `market-tab-${state.category}`
    );
  }

  function makeMiniChange(label, change) {
    const wrapper = makeElement("span", "mini-change");
    wrapper.append(
      makeElement("span", "", label),
      makeElement("strong", trendClass(change), metrics.formatPercent(change))
    );
    return wrapper;
  }

  function renderCards() {
    elements.seriesCards.replaceChildren();
    visibleSeries().forEach((series, index) => {
      const current = metrics.getMetrics(series.points);
      const button = makeElement("button", "series-card");
      button.type = "button";
      button.dataset.seriesId = series.id;
      button.setAttribute("aria-pressed", String(series.id === state.selectedId));
      button.setAttribute("aria-label", `Show ${series.name} price history`);
      button.style.setProperty("--series-color", series.color);

      const topline = makeElement("span", "card-topline");
      const name = makeElement("span", "card-name");
      const dot = makeElement("span", "series-dot");
      dot.style.setProperty("--series-color", series.color);
      name.append(dot, document.createTextNode(series.shortName));
      topline.append(name, makeElement("span", "card-index", `0${index + 1}`));

      const priceLine = makeElement("span", "card-price-line");
      priceLine.append(
        makeElement("strong", "card-price", metrics.formatPrice(current.latest.value)),
        makeElement("span", trendClass(current.day), metrics.formatPercent(current.day))
      );

      const changes = makeElement("span", "mini-changes");
      changes.append(
        makeMiniChange("24h", current.day),
        makeMiniChange("7d", current.week),
        makeMiniChange("31d", current.month),
        makeMiniChange("1y", current.year)
      );

      button.append(
        topline,
        priceLine,
        makeElement("span", "card-date", formatDate(current.latest.date)),
        makeElement("span", "card-unit", series.unit),
        changes
      );
      elements.seriesCards.append(button);
    });
  }

  function renderHistory(series) {
    elements.historyBody.replaceChildren();
    const firstIndex = Math.max(0, series.points.length - 7);
    for (let index = series.points.length - 1; index >= firstIndex; index -= 1) {
      const point = series.points[index];
      const change = metrics.getChange(series.points.slice(0, index + 1), 1);
      const row = document.createElement("tr");
      row.append(
        makeElement("td", "", formatDate(point.date)),
        makeElement("td", "", metrics.formatPrice(point.value)),
        makeElement(
          "td",
          trendClass(change),
          change ? `${metrics.formatPercent(change)} · ${metrics.formatAbsolute(change)}` : "—"
        )
      );
      elements.historyBody.append(row);
    }
  }

  function renderChart(series) {
    const points = metrics.filterByRange(series.points, state.range);
    const svg = elements.svg;
    svg.replaceChildren();
    elements.chartTooltip.hidden = true;

    if (points.length < 2) {
      svg.hidden = true;
      elements.chartEmpty.hidden = false;
      return;
    }

    svg.hidden = false;
    elements.chartEmpty.hidden = true;
    const innerWidth = chartSize.width - chartSize.left - chartSize.right;
    const innerHeight = chartSize.height - chartSize.top - chartSize.bottom;
    const baselineY = chartSize.top + innerHeight;
    const values = points.map((point) => point.value);
    const rawMinimum = Math.min(...values);
    const rawMaximum = Math.max(...values);
    const padding = (rawMaximum - rawMinimum || rawMaximum * 0.1 || 1) * 0.16;
    const minimum = Math.max(0, rawMinimum - padding);
    const maximum = rawMaximum + padding;
    const startTime = new Date(`${points[0].date}T00:00:00Z`).getTime();
    const endTime = new Date(`${points[points.length - 1].date}T00:00:00Z`).getTime();
    const timeSpan = endTime - startTime || 1;

    const xPositions = points.map((point) => {
      const time = new Date(`${point.date}T00:00:00Z`).getTime();
      return chartSize.left + (time - startTime) / timeSpan * innerWidth;
    });
    const yPositions = points.map((point) => (
      chartSize.top + (maximum - point.value) / (maximum - minimum) * innerHeight
    ));

    svg.append(
      makeSvg("title", { id: "chart-svg-title" }, `${series.name} price history`),
      makeSvg(
        "desc",
        { id: "chart-svg-description" },
        `${points.length} observations from ${formatDate(points[0].date)} to ${formatDate(points[points.length - 1].date)}. Latest price ${metrics.formatPrice(points[points.length - 1].value)}.`
      )
    );

    const definitions = makeSvg("defs");
    const gradient = makeSvg("linearGradient", {
      id: "chart-area-gradient",
      x1: "0",
      x2: "0",
      y1: "0",
      y2: "1"
    });
    gradient.append(
      makeSvg("stop", { offset: "0%", "stop-color": series.color, "stop-opacity": 0.24 }),
      makeSvg("stop", { offset: "100%", "stop-color": series.color, "stop-opacity": 0 })
    );
    definitions.append(gradient);
    svg.append(definitions);

    for (let index = 0; index <= 4; index += 1) {
      const y = chartSize.top + innerHeight * index / 4;
      const value = maximum - (maximum - minimum) * index / 4;
      svg.append(
        makeSvg("line", {
          class: "chart-grid",
          x1: chartSize.left,
          x2: chartSize.left + innerWidth,
          y1: y,
          y2: y
        }),
        makeSvg("text", {
          class: "chart-axis-label",
          x: chartSize.left - 12,
          y: y + 4,
          "text-anchor": "end"
        }, `$${value.toFixed(2)}`)
      );
    }

    const labelIndexes = [...new Set([0, 0.25, 0.5, 0.75, 1].map((ratio) => (
      Math.round((points.length - 1) * ratio)
    )))];
    for (const index of labelIndexes) {
      const anchor = index === 0 ? "start" : index === points.length - 1 ? "end" : "middle";
      const x = xPositions[index];
      svg.append(
        makeSvg("line", {
          class: "chart-grid-vertical",
          x1: x,
          x2: x,
          y1: chartSize.top,
          y2: baselineY
        }),
        makeSvg("text", {
          class: "chart-axis-label",
          x,
          y: chartSize.height - 14,
          "text-anchor": anchor
        }, formatDate(points[index].date, false))
      );
    }

    const linePath = points.map((point, index) => (
      `${index === 0 ? "M" : "L"}${xPositions[index].toFixed(2)},${yPositions[index].toFixed(2)}`
    )).join(" ");
    const areaPath = `${linePath} L${xPositions[xPositions.length - 1].toFixed(2)},${baselineY} L${xPositions[0].toFixed(2)},${baselineY} Z`;
    svg.append(
      makeSvg("path", { d: areaPath, fill: "url(#chart-area-gradient)" }),
      makeSvg("path", { class: "chart-line", d: linePath, stroke: series.color })
    );

    if (points.length <= 35) {
      points.forEach((point, index) => {
        svg.append(makeSvg("circle", {
          class: "chart-point",
          cx: xPositions[index],
          cy: yPositions[index],
          r: 3.5,
          fill: series.color
        }));
      });
    }

    const lastIndex = points.length - 1;
    svg.append(makeSvg("circle", {
      class: "chart-point",
      cx: xPositions[lastIndex],
      cy: yPositions[lastIndex],
      r: 5.5,
      fill: series.color,
      stroke: "#111922",
      "stroke-width": 3
    }));

    const crosshair = makeSvg("line", {
      class: "chart-crosshair",
      y1: chartSize.top,
      y2: baselineY
    });
    const focus = makeSvg("circle", {
      r: 6,
      fill: series.color,
      stroke: "#f2f5f7",
      "stroke-width": 2
    });
    crosshair.style.display = "none";
    focus.style.display = "none";
    svg.append(crosshair, focus);

    const overlay = makeSvg("rect", {
      class: "chart-overlay",
      x: chartSize.left,
      y: chartSize.top,
      width: innerWidth,
      height: innerHeight,
      fill: "transparent"
    });
    svg.append(overlay);

    function hideTooltip() {
      elements.chartTooltip.hidden = true;
      crosshair.style.display = "none";
      focus.style.display = "none";
    }

    overlay.addEventListener("mousemove", (event) => {
      const bounds = svg.getBoundingClientRect();
      const svgX = (event.clientX - bounds.left) / bounds.width * chartSize.width;
      let nearestIndex = 0;
      for (let index = 1; index < xPositions.length; index += 1) {
        if (Math.abs(xPositions[index] - svgX) < Math.abs(xPositions[nearestIndex] - svgX)) {
          nearestIndex = index;
        }
      }

      const x = xPositions[nearestIndex];
      const y = yPositions[nearestIndex];
      crosshair.setAttribute("x1", x);
      crosshair.setAttribute("x2", x);
      crosshair.style.display = "block";
      focus.setAttribute("cx", x);
      focus.setAttribute("cy", y);
      focus.style.display = "block";

      elements.chartTooltip.replaceChildren(
        makeElement("span", "", formatDate(points[nearestIndex].date)),
        makeElement("strong", "", metrics.formatPrice(points[nearestIndex].value))
      );
      const wrapBounds = elements.chartWrap.getBoundingClientRect();
      const pixelX = x / chartSize.width * bounds.width + bounds.left - wrapBounds.left;
      const pixelY = y / chartSize.height * bounds.height + bounds.top - wrapBounds.top;
      elements.chartTooltip.style.left = `${Math.max(8, Math.min(pixelX + 14, wrapBounds.width - 184))}px`;
      elements.chartTooltip.style.top = `${Math.max(8, pixelY - 24)}px`;
      elements.chartTooltip.hidden = false;
    });
    overlay.addEventListener("mouseleave", hideTooltip);
  }

  function renderRangeSelector() {
    const allOnly = state.category === "modules";
    for (const button of elements.rangeSelector.querySelectorAll("button[data-range]")) {
      const buttonRange = button.dataset.range === "all" ? "all" : Number(button.dataset.range);
      button.hidden = allOnly && buttonRange !== "all";
      button.setAttribute("aria-pressed", String(buttonRange === state.range));
    }
  }

  function renderDetail() {
    const series = selectedSeries();
    const current = metrics.getMetrics(series.points);
    const latest = current.latest;
    const source = data.sources[latest.source];

    elements.chartTitle.textContent = series.name;
    elements.chartDescription.textContent = series.description;
    elements.chartPrice.textContent = metrics.formatPrice(latest.value);
    elements.chartPrice.style.color = series.color;
    elements.chartUnit.textContent = `${series.unit} · ${formatDate(latest.date)}`;
    const sourceText = `Latest observation: ${source.name} · ${formatDate(latest.date)}`;
    elements.chartSource.textContent = sourceText;
    elements.chartSource.href = source.url;

    renderRangeSelector();

    renderHistory(series);
    renderChart(series);
  }

  function renderAll() {
    renderTabs();
    renderCards();
    renderDetail();
  }

  if (!data || !metrics || !Array.isArray(data.series) || data.series.length === 0) {
    document.getElementById("error-message").hidden = false;
    elements.lastUpdated.textContent = "Unavailable";
    return;
  }

  if (visibleSeries().length === 0) {
    state.category = metrics.getCategory(data.series[0]);
  }
  state.selectedId = visibleSeries()[0].id;
  elements.lastUpdated.textContent = formatTimestamp(data.updatedAt);
  elements.lastUpdated.setAttribute("datetime", data.updatedAt);
  elements.coverage.textContent = data.series.map((series) => (
    `${series.shortName}: ${series.points.length} sessions`
  )).join(" · ");

  elements.marketTabs.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-category]");
    if (!button) {
      return;
    }
    selectCategory(button.dataset.category);
    elements.marketTabs.querySelector(`[data-category="${state.category}"]`).focus();
  });

  elements.marketTabs.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
      return;
    }
    const buttons = Array.from(elements.marketTabs.querySelectorAll("button[data-category]"));
    const currentIndex = buttons.findIndex((button) => button.dataset.category === state.category);
    const direction = event.key === "ArrowRight" ? 1 : -1;
    const next = buttons[(currentIndex + direction + buttons.length) % buttons.length];
    event.preventDefault();
    selectCategory(next.dataset.category);
    elements.marketTabs.querySelector(`[data-category="${state.category}"]`).focus();
  });

  elements.seriesCards.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-series-id]");
    if (!button) {
      return;
    }
    state.selectedId = button.dataset.seriesId;
    renderAll();
    elements.seriesCards.querySelector(`[data-series-id="${state.selectedId}"]`).focus();
  });

  elements.rangeSelector.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-range]");
    if (!button) {
      return;
    }
    state.range = button.dataset.range === "all" ? "all" : Number(button.dataset.range);
    renderDetail();
  });

  renderAll();
})();
