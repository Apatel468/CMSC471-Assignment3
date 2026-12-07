(function () {
  const MARGIN = { top: 12, right: 12, bottom: 12, left: 12 };
  const COURT = { left: -250, right: 250, baseline: -52.5, halfCourt: 417.5 };
  const HEX_RADIUS_DATA = 14;
  const THREE_POINT_ZONES = new Set([
    "Left Corner 3",
    "Right Corner 3",
    "Above the Break 3",
  ]);

  let root = null;
  let svg = null;
  let hexG = null;
  let legendG = null;
  let xScale = null;
  let yScale = null;
  let hexbin = null;
  let sizeScale = null;
  let colorScale = null;
  let stateRef = null;
  let tooltip = null;
  let oldLineLayer = null;
  let width = 0;
  let plotHeight = 0;

  function isThree(zone) {
    return THREE_POINT_ZONES.has(zone);
  }

  function leagueAveragePps(season) {
    const rows = stateRef.zones.filter((d) => d.season === season);
    const attempts = d3.sum(rows, (d) => d.attempts);
    const points = d3.sum(rows, (d) => d.attempts * d.points_per_shot);
    return attempts ? points / attempts : 1;
  }

  function summarizeHex(bin) {
    let attempts = 0;
    let makes = 0;
    let points = 0;
    const zoneAttempts = {};

    bin.forEach((cell) => {
      attempts += cell.attempts;
      makes += cell.makes;
      points += cell.makes * (isThree(cell.zone) ? 3 : 2);
      zoneAttempts[cell.zone] = (zoneAttempts[cell.zone] || 0) + cell.attempts;
    });

    let zone = null;
    let zoneMax = -1;
    Object.keys(zoneAttempts).forEach((z) => {
      if (zoneAttempts[z] > zoneMax) {
        zoneMax = zoneAttempts[z];
        zone = z;
      }
    });

    return {
      x: bin.x,
      y: bin.y,
      attempts,
      makes,
      points,
      fg_pct: attempts ? makes / attempts : 0,
      points_per_shot: attempts ? points / attempts : 0,
      zone,
    };
  }

  function arcPoints(cx, cy, radius, startAngle, endAngle, steps) {
    const points = [];
    for (let i = 0; i <= steps; i++) {
      const angle = startAngle + ((endAngle - startAngle) * i) / steps;
      points.push([
        cx + radius * Math.cos(angle),
        cy + radius * Math.sin(angle),
      ]);
    }
    return points;
  }

  function pathFromFeet(points) {
    return d3.line()
      .x((d) => xScale(d[0] * 10))
      .y((d) => yScale(d[1] * 10))(points);
  }

  function restrictedArea() {
    const points = [[-4, -1.25], [-4, 0]];
    arcPoints(0, 0, 4, Math.PI, 0, 32).slice(1).forEach((p) => points.push(p));
    points.push([4, -1.25]);
    return points;
  }

  function threePointLine() {
    const radius = 23.75;
    const cornerX = 22;
    const cornerY = Math.sqrt(radius * radius - cornerX * cornerX);
    const angle = Math.atan2(cornerY, cornerX);
    const points = [[-cornerX, -5.25], [-cornerX, cornerY]];
    arcPoints(0, 0, radius, Math.PI - angle, angle, 48)
      .slice(1)
      .forEach((p) => points.push(p));
    points.push([cornerX, -5.25]);
    return points;
  }

  function drawCourt(g) {
    const court = g.append("g").attr("class", "court-lines");
    const courtWidth = xScale(COURT.right) - xScale(COURT.left);
    const courtHeight = yScale(COURT.baseline) - yScale(COURT.halfCourt);

    court.append("rect")
      .attr("class", "court-bg")
      .attr("width", courtWidth)
      .attr("height", courtHeight);

    const markings = [
      [[-25, -5.25], [25, -5.25], [25, 41.75], [-25, 41.75], [-25, -5.25]],
      [[-8, -5.25], [-8, 13.75], [8, 13.75], [8, -5.25]],
      [[-6, -5.25], [-6, 13.75]],
      [[6, -5.25], [6, 13.75]],
      arcPoints(0, 13.75, 6, 0, Math.PI, 40),
      [[-3, -1.25], [3, -1.25]],
      arcPoints(0, 0, 0.75, 0, Math.PI * 2, 24),
      restrictedArea(),
      threePointLine(),
      arcPoints(0, 41.75, 6, Math.PI, Math.PI * 2, 32),
      arcPoints(0, 41.75, 2, Math.PI, Math.PI * 2, 24),
    ];

    markings.forEach((points) => {
      court.append("path").attr("class", "court-line").attr("d", pathFromFeet(points));
    });

    court.append("path")
      .attr("class", "court-line court-line-dashed")
      .attr("d", pathFromFeet(arcPoints(0, 13.75, 6, Math.PI, Math.PI * 2, 40)));
  }

  function drawOldThreeLine(g) {
    const points = [[-22, -5.25], [-22, 0]];
    arcPoints(0, 0, 22, Math.PI, 0, 48).slice(1).forEach((p) => points.push(p));
    points.push([22, -5.25]);

    oldLineLayer = g.append("g");
    oldLineLayer.append("path")
      .attr("class", "court-line-old")
      .attr("d", pathFromFeet(points));
    oldLineLayer.append("text")
      .attr("class", "court-label")
      .attr("x", xScale(0))
      .attr("y", yScale(22 * 10) - 8)
      .text("Dashed: 22-ft line used 1994–97");
  }

  function initShotChart(selector, state) {
    stateRef = state;
    root = d3.select(selector);
    root.html("");

    width = root.node().clientWidth || 760;
    const plotWidth = width - MARGIN.left - MARGIN.right;
    const courtWidth = COURT.right - COURT.left;
    const courtHeight = COURT.halfCourt - COURT.baseline;
    plotHeight = plotWidth * (courtHeight / courtWidth);
    const height = plotHeight + MARGIN.top + MARGIN.bottom + 78;

    svg = root
      .append("svg")
      .attr("viewBox", `0 0 ${width} ${height}`)
      .attr("preserveAspectRatio", "xMidYMid meet")
      .attr("role", "img")
      .attr("aria-label", "Hexbin shot chart");

    const g = svg
      .append("g")
      .attr("transform", `translate(${MARGIN.left},${MARGIN.top})`);

    xScale = d3.scaleLinear().domain([COURT.left, COURT.right]).range([0, plotWidth]);
    yScale = d3.scaleLinear()
      .domain([COURT.baseline, COURT.halfCourt])
      .range([plotHeight, 0]);

    hexbin = d3
      .hexbin()
      .x((d) => d.x)
      .y((d) => d.y)
      .radius(HEX_RADIUS_DATA)
      .extent([
        [COURT.left, COURT.baseline],
        [COURT.right, COURT.halfCourt],
      ]);

    drawCourt(g);

    svg.append("clipPath")
      .attr("id", "shot-court-clip")
      .append("rect")
      .attr("width", plotWidth)
      .attr("height", plotHeight);

    hexG = g.append("g")
      .attr("class", "hexes")
      .attr("clip-path", "url(#shot-court-clip)");

    drawOldThreeLine(g);

    legendG = svg
      .append("g")
      .attr("class", "shot-legend")
      .attr(
        "transform",
        `translate(${MARGIN.left},${MARGIN.top + plotHeight + 20})`
      );

    tooltip = root.append("div").attr("class", "chart-tooltip").style("opacity", 0);

    updateShotChart(state.seasons[state.seasonIndex]);
  }

  function updateShotChart(season) {
    if (!hexG || !stateRef) return;

    oldLineLayer.attr("display", season === "1996-97" ? null : "none");

    const cells = stateRef.shots.filter((d) => d.season === season);
    const avg = leagueAveragePps(season);
    const hexRows = hexbin(cells).map(summarizeHex);

    const attemptValues = hexRows.map((d) => d.attempts).sort(d3.ascending);
    const sizeCap = Math.max(20, d3.quantile(attemptValues, 0.9) || 1);
    const maxRadius = Math.abs(xScale(HEX_RADIUS_DATA) - xScale(0));
    sizeScale = d3
      .scaleSqrt()
      .domain([1, sizeCap])
      .range([4, maxRadius])
      .clamp(true);

    const span = 0.35;
    colorScale = d3
      .scaleDiverging()
      .domain([avg - span, avg, avg + span])
      .interpolator((t) => d3.interpolateRdBu(1 - t))
      .clamp(true);

    const selected = stateRef.selectedZone;

    const hexes = hexG.selectAll("path").data(hexRows, (d) => `${d.x},${d.y}`);

    hexes
      .enter()
      .append("path")
      .attr("class", "shot-hex")
      .attr("stroke", "#fff")
      .attr("stroke-width", 0.4)
      .on("mouseenter", (event, d) => showTooltip(event, d))
      .on("mousemove", (event) => moveTooltip(event))
      .on("mouseleave", hideTooltip)
      .merge(hexes)
      .attr("transform", (d) => `translate(${xScale(d.x)},${yScale(d.y)})`)
      .attr("d", (d) => d3.hexbin().hexagon(sizeScale(d.attempts)))
      .attr("fill", (d) => colorScale(d.points_per_shot))
      .attr("opacity", (d) => {
        if (!selected) return 0.92;
        return d.zone === selected ? 0.95 : 0.12;
      });

    hexes.exit().remove();
    drawLegends(avg, sizeCap);
  }

  function drawLegends(avg, sizeCap) {
    legendG.selectAll("*").remove();

    legendG
      .append("text")
      .attr("x", 0)
      .attr("y", 0)
      .attr("fill", "#333")
      .attr("font-size", 11)
      .text("Hex size = attempts");

    const sizeSamples = [0.2, 0.55, 1].map((t) =>
      Math.max(1, Math.round(sizeCap * t))
    );
    const sizeRow = legendG.append("g").attr("transform", "translate(0, 26)");
    let xCursor = 0;
    sizeSamples.forEach((attempts) => {
      const r = sizeScale(attempts);
      sizeRow
        .append("path")
        .attr("d", d3.hexbin().hexagon(r))
        .attr("transform", `translate(${xCursor + r}, 0)`)
        .attr("fill", "#9aa7b5")
        .attr("stroke", "#fff");
      sizeRow
        .append("text")
        .attr("x", xCursor + r)
        .attr("y", r + 12)
        .attr("text-anchor", "middle")
        .attr("fill", "#555")
        .attr("font-size", 10)
        .text(attempts >= 1000 ? `${(attempts / 1000).toFixed(1)}k` : attempts);
      xCursor += r * 2 + 26;
    });

    const colorX = Math.min(width - MARGIN.left - MARGIN.right - 180, 300);
    const colorG = legendG.append("g").attr("transform", `translate(${colorX}, 0)`);
    colorG
      .append("text")
      .attr("x", 0)
      .attr("y", 0)
      .attr("fill", "#333")
      .attr("font-size", 11)
      .text("Color = points per shot");

    const defs = svg.selectAll("defs").data([null]).join("defs");
    const gradId = "pps-diverging";
    const grad = defs.selectAll(`#${gradId}`).data([null]).join("linearGradient").attr("id", gradId);
    grad.attr("x1", "0%").attr("x2", "100%");

    const domain = colorScale.domain();
    grad
      .selectAll("stop")
      .data(d3.range(0, 1.001, 0.05))
      .join("stop")
      .attr("offset", (d) => `${d * 100}%`)
      .attr("stop-color", (d) => colorScale(domain[0] + d * (domain[2] - domain[0])));

    colorG
      .append("rect")
      .attr("x", 0)
      .attr("y", 10)
      .attr("width", 160)
      .attr("height", 10)
      .attr("fill", `url(#${gradId})`)
      .attr("stroke", "#ccc");

    const colorAxis = d3.scaleLinear().domain([domain[0], domain[2]]).range([0, 160]);
    colorG
      .append("g")
      .attr("transform", "translate(0, 20)")
      .call(
        d3
          .axisBottom(colorAxis)
          .tickValues([domain[0], avg, domain[2]])
          .tickFormat((d) => d.toFixed(2))
          .tickSize(3)
      )
      .select(".domain")
      .attr("stroke", "#aaa");

    colorG
      .append("text")
      .attr("x", 80)
      .attr("y", 44)
      .attr("text-anchor", "middle")
      .attr("fill", "#555")
      .attr("font-size", 10)
      .text(`centered on league avg ${avg.toFixed(2)}`);
  }

  function showTooltip(event, d) {
    tooltip
      .style("opacity", 1)
      .html(
        `<strong>${d.zone || "Zone"}</strong><br/>` +
          `${d.attempts.toLocaleString()} attempts<br/>` +
          `${(d.fg_pct * 100).toFixed(1)}% FG<br/>` +
          `${d.points_per_shot.toFixed(2)} pts / shot`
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

  window.initShotChart = initShotChart;
  window.updateShotChart = updateShotChart;
})();
