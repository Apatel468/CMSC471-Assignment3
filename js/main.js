
(function () {
  const PLAY_MS = 700;

  const state = {
    seasons: [],
    seasonIndex: 0,
    selectedZone: null,
    trend: null,
    zones: null,
    shots: null,
    playing: false,
    playTimer: null,
  };

  window.appState = state;

  function currentSeason() {
    return state.seasons[state.seasonIndex];
  }

  function updateCharts() {
    const season = currentSeason();
    if (typeof window.updateTrendChart === "function") {
      window.updateTrendChart(season);
    }
    if (typeof window.updateZoneChart === "function") {
      window.updateZoneChart(season);
    }
    if (typeof window.updateShotChart === "function") {
      window.updateShotChart(season);
    }
  }

  function applySeason() {
    const season = currentSeason();
    const slider = document.getElementById("season-slider");
    const label = document.getElementById("season-label");

    slider.value = String(state.seasonIndex);
    slider.setAttribute("aria-valuetext", season);
    label.textContent = season;
    document.querySelectorAll(".season-badge strong").forEach((el) => {
      el.textContent = season;
    });
    updateCharts();
  }

  function setSeasonIndex(index) {
    if (!state.seasons.length) return;
    state.seasonIndex = Math.max(0, Math.min(index, state.seasons.length - 1));
    applySeason();
  }

  function stopPlay() {
    state.playing = false;
    if (state.playTimer !== null) {
      clearInterval(state.playTimer);
      state.playTimer = null;
    }
    const button = document.getElementById("play-button");
    button.textContent = "Play";
    button.setAttribute("aria-pressed", "false");
  }

  function stepPlay() {
    const next = state.seasonIndex + 1;
    if (next >= state.seasons.length) {
      setSeasonIndex(0);
    } else {
      setSeasonIndex(next);
    }
  }

  function togglePlay() {
    if (state.playing) {
      stopPlay();
      return;
    }
    state.playing = true;
    const button = document.getElementById("play-button");
    button.textContent = "Pause";
    button.setAttribute("aria-pressed", "true");
    state.playTimer = setInterval(stepPlay, PLAY_MS);
  }

  function setupControls() {
    const slider = document.getElementById("season-slider");
    const playButton = document.getElementById("play-button");
    slider.min = "0";
    slider.max = String(state.seasons.length - 1);
    slider.value = "0";

    slider.addEventListener("input", () => {
      stopPlay();
      setSeasonIndex(Number(slider.value));
    });

    playButton.addEventListener("click", togglePlay);
  }

  function loadData() {
    return Promise.all([
      d3.json("data/trend.json"),
      d3.json("data/zones.json"),
      d3.json("data/shots_binned.json"),
    ]).then(([trend, zones, shots]) => {
      state.trend = trend;
      state.zones = zones;
      state.shots = shots;
      state.seasons = trend.map((d) => d.season);
    });
  }

  function initCharts() {
    if (typeof window.initTrendChart === "function") {
      window.initTrendChart("#trend-chart", state);
    }
    if (typeof window.initZoneChart === "function") {
      window.initZoneChart("#zone-chart", state);
    }
    if (typeof window.initShotChart === "function") {
      window.initShotChart("#shot-chart", state);
    }
  }

  document.getElementById("season-label").textContent = "loading…";
  loadData()
    .then(() => {
      setupControls();
      initCharts();
      setSeasonIndex(0);
    })
    .catch((error) => {
      console.error("Failed to load data:", error);
      document.getElementById("season-label").textContent = "data load failed";
    });
})();
