# Why the Three-Point Shot Took Over the NBA

An interactive D3 visualization for CMSC471 Assignment 3. It shows how NBA teams went from about 13 to 17 three-point attempts per game in the late 1990s to nearly 38 by 2024-25, and why: once you look at expected points per shot, mid-range jumpers are usually the worst deal on the court.

One season slider (with a Play button) controls every chart on the page, so you can watch the league change from 1996-97 to 2024-25.

## The Charts

1. **The Change (trend chart)**: League-average three-point attempts per game by season. Key moments are annotated, and an orange marker follows the selected season.
2. **The Math (zone chart)**: Points per shot for each shot zone (Restricted Area, Paint, Mid-Range, Left/Right Corner 3, Above the Break 3). Click a bar to highlight that zone on the shot chart.
3. **Where Shots Moved (shot chart)**: A half-court hexbin map. Hex size shows how often teams shoot from a spot, and color shows points per shot compared to the league average. A dashed line marks the shorter 22-ft three-point line used from 1994 to 1997.

All charts have hover tooltips.

## Project Structure

```
index.html            Page layout and text
css/style.css         Styles
js/main.js            Shared state, season slider, Play button, data loading
js/trendChart.js      3PA per game line chart
js/zoneChart.js       Points per shot bar chart by zone
js/shotChart.js       Hexbin shot chart on a drawn half court
data/trend.json       3PA per game and 3P% by season
data/zones.json       Attempts, makes, FG%, points per shot, and share by zone
data/shots_binned.json  Shot locations binned into ~1 ft cells
scripts/fetch_data.py Downloads and processes the data
scripts/requirements.txt  Python packages for the data script
```

## Running It Locally

The page loads JSON with `d3.json`, so opening `index.html` directly from your file system won't work. Start a local server from the project root instead:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000 in your browser.

D3 v7 and d3-hexbin load from a CDN, so you need an internet connection.


The script pulls every regular-season shot for each season one month at a time (the NBA API cuts off around 100k rows per request) and caches raw files in `scripts/raw/` (ignored by git). It then writes the three JSON files in `data/`. The first full run takes a while because of API rate limits, but cached seasons are reused after that.

How the numbers are built:
- **Points per shot** = FG% x point value (3 for three-point zones, 2 for everything else)
- Backcourt shots are dropped
- Shot chart bins with fewer than 3 attempts are dropped to keep the file small

## Data Source

Shot locations and team totals come from [NBA.com Stats](https://www.nba.com/stats) through the [nba_api](https://github.com/swar/nba_api) Python package (regular season, 1996-97 through 2024-25).

## Built With

- [D3.js v7](https://d3js.org/)
- [d3-hexbin](https://github.com/d3/d3-hexbin)
- Python (nba_api, pandas, numpy) for data processing
