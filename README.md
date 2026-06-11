# IPL 14-0

Draft the greatest IPL team ever assembled. Can you go 14-0?

## How to run locally

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173

## How it works

1. **Start Draft** — 11 random franchise-season pools are generated
2. **Pick 1 player** from each pool (12-second timer)
3. **Get your result** — the engine calculates team strength and simulates 14 matches

## File structure

```
14-0/
├── data/
│   └── etl/
│       └── process_cricsheet.py   # Real ETL: Cricsheet CSV → player_seasons.json
├── frontend/
│   ├── src/
│   │   ├── engine/
│   │   │   ├── draft.js           # Draft pool generator
│   │   │   └── simulation.js      # Team strength + season simulation
│   │   ├── components/
│   │   │   ├── Landing.jsx
│   │   │   ├── Draft.jsx
│   │   │   └── Results.jsx
│   │   └── data/
│   │       └── player_seasons.json  # Seed data: 105 records, 21 franchise-seasons
│   └── package.json
```

## Using real Cricsheet data

```bash
# 1. Download IPL ball-by-ball data
# https://cricsheet.org/downloads/ipl_csv2.zip
# Unzip all CSVs into data/raw/

# 2. Install Python deps
pip install pandas numpy

# 3. Run ETL (replaces the seed JSON with ~800 real records)
python data/etl/process_cricsheet.py
```

## Rating system

- **Batting**: percentile(avg)×0.30 + percentile(sr)×0.30 + percentile(runs)×0.20 + percentile(boundary%)×0.10 + consistency×0.10
- **Bowling**: percentile(weighted_wickets)×0.35 + percentile(economy)×0.30 + percentile(bowling_sr)×0.25 + fielding×0.10
- **Team strength**: batting×0.40 + bowling×0.40 + balance×0.20 + star factor

All normalization is **within-season** — Kohli 2016 is ranked against 2016 peers only.

## Season simulation

Win probability: `p = 1 / (1 + exp(-0.07 × (strength - 50)))`

14 games simulated with ±5 strength variance. Getting 14-0 requires strength ~95+ — happens ~4% of the time for elite teams.
