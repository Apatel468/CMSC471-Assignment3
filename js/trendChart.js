(function () {
  const MARGIN = { top: 28, right: 24, bottom: 52, left: 52 };
  const HEIGHT = 320;

  const ANNOTATIONS = [
    { season: "2014-15", label: "2015 Warriors title" },
    { season: "2017-18", label: "2018 Rockets" },
  ];

  let root = null;
  let svg = null;
  let x = null;
  let y = null;
  let data = [];
  let marker = null;
  let tooltip = null;

  function formatPct(value) {
    return (value * 100).toFixed(1) + "%";
  }

  function initTrendChart(selector, state) {
    root = d3.select(selector);
    root.html("");
    data = state.trend.slice();

    const width = root.node().clientWidth || 760;
    const innerWidth = width - MARGIN.left - MARGIN.right;
    const innerHeight = HEIGHT - MARGIN.top - MARGIN.bottom;

    svg = root
      .append("svg")
      .attr("viewBox", `0 0 ${width} ${HEIGHT}`)
      .attr("preserveAspectRatio", "xMidYMid meet")
      .attr("role", "img")
      .attr("aria-label", "League average three-point attempts per game by season");

    const g = svg
      .append("g")
      .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

    x = d3
      .scalePoint()
      .domain(data.map((d) => d.season))
      .range([0, innerWidth])
      .padding(0.05);

    y = d3
      .scaleLinear()
      .domain([0, d3.max(data, (d) => d.fg3a_per_game) * 1.08])
      .nice()
      .range([innerHeight, 0]);

    const tickSeasons = data
      .map((d) => d.season)
      .filter((season, i) => i % 4 === 0 || i === data.length - 1);

    g.append("g")
      .attr("class", "axis axis-x")
      .attr("transform", `translate(0,${innerHeight})`)
      .call(d3.axisBottom(x).tickValues(tickSeasons))
      .selectAll("text")
      .attr("transform", "rotate(-35)")
      .style("text-anchor", "end");

    g.append("g")
      .attr("class", "axis axis-y")
      .call(d3.axisLeft(y).ticks(6));

    g.append("text")
      .attr("class", "axis-label")
      .attr("x", innerWidth / 2)
      .attr("y", innerHeight + 46)
      .attr("text-anchor", "middle")
      .text("Season");

    g.append("text")
      .attr("class", "axis-label")
      .attr("transform", "rotate(-90)")
      .attr("x", -innerHeight / 2)
      .attr("y", -38)
      .attr("text-anchor", "middle")
      .text("League avg 3PA per game");

    const line = d3
      .line()
      .x((d) => x(d.season))
      .y((d) => y(d.fg3a_per_game));

    g.append("path")
      .datum(data)
      .attr("class", "trend-line")
      .attr("fill", "none")
      .attr("stroke", "#1f4e79")
      .attr("stroke-width", 2.5)
      .attr("d", line);

    g.selectAll(".hover-dot")
      .data(data)
      .join("circle")
      .attr("class", "hover-dot")
      .attr("cx", (d) => x(d.season))
      .attr("cy", (d) => y(d.fg3a_per_game))
      .attr("r", 8)
      .attr("fill", "transparent")
      .on("mouseenter", (event, d) => showTooltip(event, d))
      .on("mousemove", (event) => moveTooltip(event))
      .on("mouseleave", hideTooltip);

    drawAnnotations(g);

    marker = g
      .append("circle")
      .attr("class", "season-marker")
      .attr("r", 5.5)
      .attr("fill", "#c45c26")
      .attr("stroke", "#fff")
      .attr("stroke-width", 2);

    tooltip = root.append("div").attr("class", "chart-tooltip").style("opacity", 0);

    updateTrendChart(state.seasons[state.seasonIndex]);
  }

  function drawAnnotations(g) {
    ANNOTATIONS.forEach((anno) => {
      const row = data.find((d) => d.season === anno.season);
      if (!row) return;

      const cx = x(row.season);
      const cy = y(row.fg3a_per_game);

      g.append("circle")
        .attr("cx", cx)
        .attr("cy", cy)
        .attr("r", 3.5)
        .attr("fill", "#1a1a1a");

      g.append("text")
        .attr("class", "anno-label")
        .attr("x", cx)
        .attr("y", cy - 12)
        .attr("text-anchor", "middle")
        .text(anno.label);
    });
  }

  function updateTrendChart(season) {
    if (!marker || !x || !y) return;
    const row = data.find((d) => d.season === season);
    if (!row) return;

    marker
      .transition()
      .duration(200)
      .attr("cx", x(row.season))
      .attr("cy", y(row.fg3a_per_game));
  }

  function showTooltip(event, d) {
    tooltip
      .style("opacity", 1)
      .html(
        `<strong>${d.season}</strong><br/>` +
          `${d.fg3a_per_game.toFixed(1)} 3PA per game<br/>` +
          `${formatPct(d.fg3_pct)} 3P%`
      );
    moveTooltip(event);
  }

  function moveTooltip(event) {
    const bounds = root.node().getBoundingClientRect();
    const left = event.clientX - bounds.left + 12;
    const top = event.clientY - bounds.top - 12;
    tooltip.style("left", `${left}px`).style("top", `${top}px`);
  }

  function hideTooltip() {
    tooltip.style("opacity", 0);
  }

  window.initTrendChart = initTrendChart;
  window.updateTrendChart = updateTrendChart;
})();
