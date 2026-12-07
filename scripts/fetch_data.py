"""
Fetch real NBA shot and team stats (1996-97 through 2024-25) via nba_api,
cache raw responses, and write small aggregate JSON files for the site.

Run from the project root:
    python3 scripts/fetch_data.py

Requires packages listed in scripts/requirements.txt.
"""

import json
import time
from pathlib import Path

import numpy as np
import pandas as pd
from nba_api.stats.endpoints import leaguedashteamstats, shotchartdetail

# Regular seasons from 1996-97 through 2024-25.
FIRST_YEAR = 1996
LAST_YEAR = 2024
SEASONS = [f"{y}-{str(y + 1)[-2:]}" for y in range(FIRST_YEAR, LAST_YEAR + 1)]

ROOT = Path(__file__).resolve().parents[1]
RAW_DIR = ROOT / "scripts" / "raw"
DATA_DIR = ROOT / "data"

# Zones used in the assignment (SHOT_ZONE_BASIC). Backcourt shots are dropped.
ZONES = [
    "Restricted Area",
    "In The Paint (Non-RA)",
    "Mid-Range",
    "Left Corner 3",
    "Right Corner 3",
    "Above the Break 3",
]
THREE_POINT_ZONES = {"Left Corner 3", "Right Corner 3", "Above the Break 3"}

# LOC_X / LOC_Y are tenths of a foot; ~10x10 unit cells keep each season small.
BIN_SIZE = 10

# Columns kept in raw shot caches.
SHOT_COLS = [
    "GAME_ID",
    "SHOT_TYPE",
    "SHOT_ZONE_BASIC",
    "SHOT_DISTANCE",
    "LOC_X",
    "LOC_Y",
    "SHOT_MADE_FLAG",
]


def request_with_retry(endpoint, max_retries=3, sleep_seconds=1.0, **kwargs):
    """Call an nba_api endpoint; sleep between tries and retry on failure."""
    last_error = None
    for attempt in range(1, max_retries + 1):
        try:
            frame = endpoint(timeout=120, **kwargs).get_data_frames()[0]
            time.sleep(sleep_seconds)
            return frame
        except Exception as error:  # network / API errors vary by type
            last_error = error
            print(f"  retry {attempt}/{max_retries}: {error}")
            time.sleep(sleep_seconds * attempt)
    raise RuntimeError(f"Request failed after {max_retries} tries: {kwargs}") from last_error


def download_shots(season):
    """
    Download league-wide regular-season FGA for one season.

    ShotChartDetail truncates near 100k rows, so pull one calendar month at a
    time (month=1..12) and concatenate. Cache the result under scripts/raw/.
    """
    path = RAW_DIR / f"shots_{season}.csv.gz"
    if path.exists():
        print(f"  using cached shots: {path.name}")
        return pd.read_csv(path)

    months = []
    for month in range(1, 13):
        print(f"  shots month {month}/12...")
        frame = request_with_retry(
            shotchartdetail.ShotChartDetail,
            team_id=0,
            player_id=0,
            season_nullable=season,
            season_type_all_star="Regular Season",
            context_measure_simple="FGA",
            month=str(month),
        )
        if len(frame) >= 100000:
            raise RuntimeError(
                f"{season} month {month} returned {len(frame)} rows; "
                "response may be truncated. Stopping instead of inventing data."
            )
        months.append(frame[SHOT_COLS])

    shots = pd.concat(months, ignore_index=True)
    shots.to_csv(path, index=False, compression="gzip")
    print(f"  saved {len(shots)} shots -> {path.name}")
    return shots


def download_team_stats(season):
    """Pull per-game team totals (includes FG3A and FG3_PCT) for one season."""
    path = RAW_DIR / f"team_stats_{season}.csv"
    if path.exists():
        print(f"  using cached team stats: {path.name}")
        return pd.read_csv(path)

    frame = request_with_retry(
        leaguedashteamstats.LeagueDashTeamStats,
        season=season,
        season_type_all_star="Regular Season",
        per_mode_detailed="PerGame",
    )
    frame.to_csv(path, index=False)
    print(f"  saved team stats -> {path.name}")
    return frame


def build_trend_row(season, teams):
    """League-average 3PA per game and 3P% from PerGame team stats."""
    return {
        "season": season,
        "fg3a_per_game": round(float(teams["FG3A"].mean()), 3),
        "fg3_pct": round(float(teams["FG3_PCT"].mean()), 4),
    }


def build_zone_rows(season, shots):
    """One row per SHOT_ZONE_BASIC zone with efficiency and attempt share."""
    zone_shots = shots[shots["SHOT_ZONE_BASIC"].isin(ZONES)].copy()
    total_attempts = len(zone_shots)
    if total_attempts == 0:
        raise RuntimeError(f"No zone shots for {season}; stopping.")

    rows = []
    for zone in ZONES:
        subset = zone_shots[zone_shots["SHOT_ZONE_BASIC"] == zone]
        attempts = int(len(subset))
        makes = int(subset["SHOT_MADE_FLAG"].sum()) if attempts else 0
        fg_pct = (makes / attempts) if attempts else 0.0
        point_value = 3 if zone in THREE_POINT_ZONES else 2
        rows.append(
            {
                "season": season,
                "zone": zone,
                "attempts": attempts,
                "makes": makes,
                "fg_pct": round(fg_pct, 4),
                "points_per_shot": round(fg_pct * point_value, 4),
                "share_of_attempts": round(attempts / total_attempts, 4),
            }
        )
    return rows


def build_binned_rows(season, shots):
    """Bin half-court shots into ~10x10 LOC_X/LOC_Y cells with attempts/makes."""
    half = shots[
        (shots["LOC_X"].abs() <= 250)
        & (shots["LOC_Y"] >= -50)
        & (shots["LOC_Y"] <= 420)
        & shots["SHOT_ZONE_BASIC"].isin(ZONES)
    ].copy()

    half["bin_x"] = (np.floor(half["LOC_X"] / BIN_SIZE) * BIN_SIZE + BIN_SIZE / 2).astype(int)
    half["bin_y"] = (np.floor(half["LOC_Y"] / BIN_SIZE) * BIN_SIZE + BIN_SIZE / 2).astype(int)

    grouped = (
        half.groupby(["bin_x", "bin_y", "SHOT_ZONE_BASIC"], as_index=False)
        .agg(attempts=("SHOT_MADE_FLAG", "size"), makes=("SHOT_MADE_FLAG", "sum"))
    )
    # Drop sparse cells so each season stays small for GitHub Pages.
    grouped = grouped[grouped["attempts"] >= 3]

    rows = []
    for row in grouped.itertuples(index=False):
        rows.append(
            {
                "season": season,
                "x": int(row.bin_x),
                "y": int(row.bin_y),
                "zone": row.SHOT_ZONE_BASIC,
                "attempts": int(row.attempts),
                "makes": int(row.makes),
            }
        )
    return rows


def print_preview(name, rows, n=3):
    """Print row count and a few sample rows for the writeup."""
    print(f"\n=== {name}: {len(rows)} rows ===")
    for sample in rows[:n]:
        print(json.dumps(sample))


def main():
    """Download (or reuse cache), aggregate, write JSON, and print previews."""
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    trend_rows = []
    zone_rows = []
    binned_rows = []

    for season in SEASONS:
        print(f"\nSeason {season}")
        shots = download_shots(season)
        teams = download_team_stats(season)

        trend_rows.append(build_trend_row(season, teams))
        zone_rows.extend(build_zone_rows(season, shots))
        binned_rows.extend(build_binned_rows(season, shots))

    # Write the three small processed files used by the static site.
    outputs = {
        "trend.json": trend_rows,
        "zones.json": zone_rows,
        "shots_binned.json": binned_rows,
    }
    for filename, rows in outputs.items():
        path = DATA_DIR / filename
        path.write_text(json.dumps(rows, indent=2))
        print(f"Wrote {path} ({path.stat().st_size / 1024:.1f} KB)")

    print_preview("trend.json", trend_rows)
    print_preview("zones.json", zone_rows)
    print_preview("shots_binned.json", binned_rows)
    print("\nDone. Phase 1 data files are ready in data/.")


if __name__ == "__main__":
    main()
