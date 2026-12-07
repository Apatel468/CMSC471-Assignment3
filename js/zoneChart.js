(function () {
  const MARGIN = { top: 16, right: 56, bottom: 40, left: 150 };
  const HEIGHT = 300;
  const BAR_COLOR = "#1f4e79";
  const BAR_SELECTED = "#c45c26";

  let root = null;
  let svg = null;
  let g = null;
  let x = null;
  let y = null;
  let innerWidth = 0;
  let innerHeight = 0;
  let stateRef = null;
  let avgLine = null;
  let avgLabel = null;
  let tooltip = null;

  function rowsForSeason(season) {
    return stateRef.zones
      .filter((d) => d.season === season)
      .slice()
      .sort((a, b) => b.points_per_shot - a.points_per_shot);
  }

  function leagueAveragePps(rows) {
    const attempts = d3.sum(rows, (d) => d.attempts);
    const points = d3.sum(rows, (d) => d.attempts * d.points_per_shot);
    return attempts ? points / attempts : 0;
  }

  function initZoneChart(selector, state) {
    stateRef = state;
    root = d3.select(selector);
    root.html("");

    const width = root.node().clientWidth || 760;
    innerWidth = width - MARGIN.left - MARGIN.right;
    innerHeight = HEIGHT - MARGIN.top - MARGIN.bottom;

    svg = root
      .append("svg")
      .attr("viewBox", `0 0 ${width} ${HEIGHT}`)
      .attr("preserveAspectRatio", "xMidYMid meet")
      .attr("role", "img")
      .attr("aria-label", "Points per shot by court zone");

    g = svg
      .append("g")
      .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

    x = d3.scaleLinear().range([0, innerWidth]);
    y = d3.scaleBand().range([0, innerHeight]).padding(0.22);

    g.append("g").attr("class", "axis axis-x").attr("transform", `translate(0,${innerHeight})`);
    g.append("g").attr("class", "axis axis-y");

    g.append("text")
      .attr("class", "axis-label")
      .attr("x", innerWidth / 2)
      .attr("y", innerHeight + 34)
      .attr("text-anchor", "middle")
      .text("Points per shot");

    avgLine = g
      .append("line")
      .attr("class", "avg-line")
      .attr("y1", 0)
      .attr("y2", innerHeight)
      .attr("stroke", "#666")
      .attr("stroke-width", 1.5)
      .attr("stroke-dasharray", "5 4");

    avgLabel = g
      .append("text")
      .attr("class", "avg-label")
      .attr("y", -4)
      .attr("text-anchor", "middle")
      .attr("fill", "#555")
      .attr("font-size", 11);

    g.append("g").attr("class", "bars");
    g.append("g").attr("class", "value-labels");

    tooltip = root.append("div").attr("class", "chart-tooltip").style("opacity", 0);

    updateZoneChart(state.seasons[state.seasonIndex]);
  }

  function toggleZone(zone) {
    stateRef.selectedZone = stateRef.selectedZone === zone ? null : zone;
    updateZoneChart(stateRef.seasons[stateRef.seasonIndex]);
    if (typeof window.updateShotChart === "function") {
      window.updateShotChart(stateRef.seasons[stateRef.seasonIndex]);
    }
  }

  function updateZoneChart(season) {
    if (!g || !stateRef) return;

    const rows = rowsForSeason(season);
    const avg = leagueAveragePps(rows);

    x.domain([0, Math.max(1.4, d3.max(rows, (d) => d.points_per_shot) * 1.08)]);
    y.domain(rows.map((d) => d.zone));

    g.select(".axis-x")
      .transition()
      .duration(450)
      .call(d3.axisBottom(x).ticks(5).tickFormat(d3.format(".2f")));

    g.select(".axis-y")
      .transition()
      .duration(450)
      .call(d3.axisLeft(y).tickSize(0))
      .selectAll("text")
      .style("font-size", "11px");

    g.select(".axis-y").select(".domain").attr("stroke", "none");

    avgLine
      .transition()
      .duration(450)
      .attr("x1", x(avg))
      .attr("x2", x(avg));

    avgLabel
      .transition()
      .duration(450)
      .attr("x", x(avg))
      .text(`League avg ${avg.toFixed(2)}`);

    const bars = g
      .select(".bars")
      .selectAll("rect")
      .data(rows, (d) => d.zone);

    const barsMerged = bars
      .enter()
      .append("rect")
      .attr("class", "zone-bar")
      .attr("x", 0)
      .attr("y", (d) => y(d.zone))
      .attr("height", y.bandwidth())
      .attr("width", 0)
      .attr("cursor", "pointer")
      .on("click", (event, d) => toggleZone(d.zone))
      .on("mouseenter", (event, d) => showTooltip(event, d))
      .on("mousemove", (event) => moveTooltip(event))
      .on("mouseleave", hideTooltip)
      .merge(bars);

    barsMerged
      .attr("fill", (d) =>
        d.zone === stateRef.selectedZone ? BAR_SELECTED : BAR_COLOR
      )
      .attr("opacity", (d) =>
        stateRef.selectedZone && d.zone !== stateRef.selectedZone ? 0.45 : 1
      )
      .transition()
      .duration(450)
      .attr("y", (d) => y(d.zone))
      .attr("height", y.bandwidth())
      .attr("width", (d) => x(d.points_per_shot));

    bars.exit().transition().duration(300).attr("width", 0).remove();

    const labels = g
      .select(".value-labels")
      .selectAll("text")
      .data(rows, (d) => d.zone);

    labels
      .enter()
      .append("text")
      .attr("class", "bar-value")
      .attr("dy", "0.35em")
      .attr("fill", "#333")
      .attr("font-size", 11)
      .attr("pointer-events", "none")
      .merge(labels)
      .transition()
      .duration(450)
      .attr("x", (d) => x(d.points_per_shot) + 6)
      .attr("y", (d) => y(d.zone) + y.bandwidth() / 2)
      .text((d) => d.points_per_shot.toFixed(2));

    labels.exit().remove();
  }

  function showTooltip(event, d) {
    tooltip
      .style("opacity", 1)
      .html(
        `<strong>${d.zone}</strong><br/>` +
          `${d.points_per_shot.toFixed(3)} pts / shot<br/>` +
          `${(d.fg_pct * 100).toFixed(1)}% FG · ` +
          `${(d.share_of_attempts * 100).toFixed(1)}% of attempts`
      );
    moveTooltip(event);
  }

  function moveTooltip(event) {
    const bounds = root.node().getBoundingClientRect();
    tooltip
      .style("left", `${event.clientX - bounds.left + 12}px`)
      .style("top", `${event.clientY - bounds.top - 12}px`);
  }

  function hideTooltip() {
    tooltip.style("opacity", 0);
  }

  window.initZoneChart = initZoneChart;
  window.updateZoneChart = updateZoneChart;
})();
