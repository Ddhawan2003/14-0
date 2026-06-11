"""
IPL 14-0 ETL pipeline — Cricsheet ball-by-ball CSV → player_seasons.json

Usage:
    1. Download Cricsheet IPL data from https://cricsheet.org/downloads/ipl_csv2.zip
    2. Unzip all match CSVs into data/raw/
    3. python data/etl/process_cricsheet.py

Output: frontend/src/data/player_seasons.json (~800 records)
"""

import os, json, glob
from pathlib import Path
import pandas as pd
import numpy as np

RAW_DIR = Path("data/raw")
OUT_PATH = Path("frontend/src/data/player_seasons.json")

VALID_BOWLING_DISMISSALS = {
    "bowled", "caught", "caught and bowled", "lbw",
    "stumped", "hit wicket", "hit the ball twice"
}

MIN_BATTER_INNINGS = 5
MIN_BATTER_BALLS = 100
MIN_BOWLER_INNINGS = 4
MIN_BOWLER_BALLS = 60
MIN_MATCHES = 4


def load_raw(raw_dir: Path) -> pd.DataFrame:
    frames = []
    for path in glob.glob(str(raw_dir / "*.csv")):
        df = pd.read_csv(path, low_memory=False)
        # Cricsheet v2 column names vary; normalise
        df.columns = [c.strip().lower().replace(" ", "_") for c in df.columns]
        frames.append(df)
    return pd.concat(frames, ignore_index=True)


def aggregate_batting(df: pd.DataFrame) -> pd.DataFrame:
    # Legal batting balls (not wide)
    bat_df = df[df.get("wides", 0).fillna(0) == 0].copy()

    grp = bat_df.groupby(["batter", "season", "match_id"])
    match_scores = grp["runs_off_bat"].sum().reset_index()
    match_scores.columns = ["player", "season", "match_id", "score"]

    player_match_counts = match_scores.groupby(["player", "season"])["match_id"].nunique().reset_index()
    player_match_counts.columns = ["player", "season", "matches"]

    agg = bat_df.groupby(["batter", "season"]).agg(
        runs=("runs_off_bat", "sum"),
        balls_faced=("runs_off_bat", "count"),
        innings=("match_id", "nunique"),
        boundary_4s=("runs_off_bat", lambda x: (x == 4).sum()),
        boundary_6s=("runs_off_bat", lambda x: (x == 6).sum()),
    ).reset_index().rename(columns={"batter": "player"})

    # Dismissals (not run-outs)
    dismissed = df[
        df["wicket_type"].notna() &
        (df["wicket_type"] != "run out") &
        df["player_dismissed"].notna()
    ].groupby(["player_dismissed", "season"]).size().reset_index()
    dismissed.columns = ["player", "season", "dismissals"]

    agg = agg.merge(dismissed, on=["player", "season"], how="left")
    agg["dismissals"] = agg["dismissals"].fillna(0)
    agg = agg.merge(player_match_counts, on=["player", "season"], how="left")

    # Consistency score per player-season
    per_match = match_scores.groupby(["player", "season"])["score"].agg(
        ["mean", "std"]
    ).reset_index()
    per_match["consistency_score"] = 1 - (per_match["std"] / per_match["mean"].replace(0, np.nan)).clip(0, 1)
    per_match["consistency_score"] = per_match["consistency_score"].fillna(0.5)
    agg = agg.merge(per_match[["player", "season", "consistency_score"]], on=["player", "season"], how="left")
    agg["consistency_score"] = agg["consistency_score"].fillna(0.5)

    agg["strike_rate"] = (agg["runs"] / agg["balls_faced"].replace(0, np.nan)) * 100
    agg["average"] = agg["runs"] / agg["dismissals"].replace(0, 1)
    agg["boundary_pct"] = (agg["boundary_4s"] + agg["boundary_6s"] * 1.5) / agg["balls_faced"].replace(0, np.nan)
    agg = agg.fillna(0)

    # Apply minimums
    agg = agg[(agg["innings"] >= MIN_BATTER_INNINGS) & (agg["balls_faced"] >= MIN_BATTER_BALLS) & (agg["matches"] >= MIN_MATCHES)]
    return agg


def aggregate_bowling(df: pd.DataFrame) -> pd.DataFrame:
    # Legal bowling deliveries
    bowl_df = df[(df.get("wides", 0).fillna(0) == 0) & (df.get("noballs", 0).fillna(0) == 0)].copy()

    agg = bowl_df.groupby(["bowler", "season"]).agg(
        balls_bowled=("runs_off_bat", "count"),
        runs_conceded=("runs_off_bat", "sum"),
        innings=("match_id", "nunique"),
    ).reset_index().rename(columns={"bowler": "player"})

    # Add wides and noballs to runs conceded
    extras = df.groupby(["bowler", "season"]).agg(
        extra_runs=(["wides", "noballs"], lambda x: x.fillna(0).sum())
    ).reset_index()

    # Wickets
    wickets_df = df[df["wicket_type"].isin(VALID_BOWLING_DISMISSALS)]
    wickets = wickets_df.groupby(["bowler", "season"]).size().reset_index()
    wickets.columns = ["player", "season", "wickets"]

    # Phase-weighted wickets
    wickets_phase = wickets_df.copy()
    wickets_phase["phase_weight"] = wickets_phase["over"].apply(
        lambda o: 1.4 if (o <= 6 or o >= 16) else 1.0
    )
    pw = wickets_phase.groupby(["bowler", "season"])["phase_weight"].sum().reset_index()
    pw.columns = ["player", "season", "phase_weighted_wickets"]

    # Death/PP wickets
    pp_wickets = wickets_df[wickets_df["over"] <= 6].groupby(["bowler", "season"]).size().reset_index()
    pp_wickets.columns = ["player", "season", "pp_wickets"]
    death_wickets = wickets_df[wickets_df["over"] >= 16].groupby(["bowler", "season"]).size().reset_index()
    death_wickets.columns = ["player", "season", "death_wickets"]

    agg = agg.merge(wickets, on=["player", "season"], how="left")
    agg = agg.merge(pw, on=["player", "season"], how="left")
    agg = agg.merge(pp_wickets, on=["player", "season"], how="left")
    agg = agg.merge(death_wickets, on=["player", "season"], how="left")
    agg = agg.fillna(0)

    agg["overs"] = agg["balls_bowled"] / 6.0
    agg["economy"] = agg["runs_conceded"] / agg["overs"].replace(0, np.nan)
    agg["bowling_sr"] = agg["balls_bowled"] / agg["wickets"].replace(0, 1)
    agg = agg.fillna(0)

    # Matches
    match_counts = bowl_df.groupby(["bowler", "season"])["match_id"].nunique().reset_index()
    match_counts.columns = ["player", "season", "matches"]
    agg = agg.merge(match_counts, on=["player", "season"], how="left")

    agg = agg[(agg["innings"] >= MIN_BOWLER_INNINGS) & (agg["balls_bowled"] >= MIN_BOWLER_BALLS) & (agg["matches"] >= MIN_MATCHES)]
    return agg


def fielding_proxy(df: pd.DataFrame) -> pd.DataFrame:
    caught = df[
        df["wicket_type"].isin(["caught", "caught and bowled"]) & df["fielder"].notna()
    ].groupby(["fielder", "season"]).size().reset_index()
    caught.columns = ["player", "season", "fielding_dismissals"]

    runout = df[
        (df["wicket_type"] == "run out") & df["fielder"].notna()
    ].groupby(["fielder", "season"]).size().reset_index()
    runout.columns = ["player", "season", "runout_dismissals"]

    fld = caught.merge(runout, on=["player", "season"], how="outer").fillna(0)
    fld["dismissals_fielding"] = fld["fielding_dismissals"] + fld["runout_dismissals"]
    return fld[["player", "season", "dismissals_fielding"]]


def percentile_rank(series: pd.Series, ascending=False) -> pd.Series:
    if ascending:
        return series.rank(pct=True, ascending=True, method="average") * 100
    return series.rank(pct=True, ascending=False, method="average") * 100


def compute_batting_rating(bat: pd.DataFrame) -> pd.DataFrame:
    bat = bat.copy()
    for col in ["average", "strike_rate", "runs", "boundary_pct"]:
        bat[f"pct_{col}"] = bat.groupby("season")[col].transform(percentile_rank)

    bat["batting_rating"] = (
        bat["pct_average"] * 0.30 +
        bat["pct_strike_rate"] * 0.30 +
        bat["pct_runs"] * 0.20 +
        bat["pct_boundary_pct"] * 0.10 +
        bat["consistency_score"] * 100 * 0.10
    ).clip(0, 95)
    return bat


def compute_bowling_rating(bowl: pd.DataFrame, fld: pd.DataFrame) -> pd.DataFrame:
    bowl = bowl.copy()
    bowl = bowl.merge(fld, on=["player", "season"], how="left")
    bowl["dismissals_fielding"] = bowl["dismissals_fielding"].fillna(0)

    bowl["pct_pww"] = bowl.groupby("season")["phase_weighted_wickets"].transform(percentile_rank)
    bowl["pct_economy"] = bowl.groupby("season")["economy"].transform(lambda x: percentile_rank(x, ascending=True))
    bowl["pct_bowling_sr"] = bowl.groupby("season")["bowling_sr"].transform(lambda x: percentile_rank(x, ascending=True))
    bowl["pct_fielding"] = bowl.groupby("season")["dismissals_fielding"].transform(percentile_rank)

    bowl["bowling_rating"] = (
        bowl["pct_pww"] * 0.35 +
        bowl["pct_economy"] * 0.30 +
        bowl["pct_bowling_sr"] * 0.25 +
        bowl["pct_fielding"] * 0.10
    ).clip(0, 95)
    return bowl


def infer_role(row) -> str:
    br = row.get("bowling_rating", 0)
    sr = row.get("strike_rate", 0)
    avg = row.get("average", 0)
    opm = row.get("overs_per_match", 0)
    bat_r = row.get("batting_rating", 0)
    death_wk = row.get("death_wickets", 0)
    total_wk = row.get("wickets", 1)

    if opm >= 2.5 and br >= 55:
        if bat_r >= 50:
            return "ALL_ROUNDER"
        if death_wk > 0.6 * max(total_wk, 1):
            return "DEATH_BOWLER"
        return "SPINNER" if row.get("is_spinner", False) else "PACE_BOWLER"

    if sr >= 145 and avg >= 25:
        return "FINISHER"
    if sr >= 130 and avg >= 30:
        return "OPENER"
    if sr >= 120 and avg >= 20:
        return "MIDDLE_ORDER"
    if avg >= 30:
        return "ANCHOR"

    if br >= 40:
        if death_wk > 0.6 * max(total_wk, 1):
            return "DEATH_BOWLER"
        return "PACE_BOWLER"

    return "MIDDLE_ORDER"


def extract_team(df: pd.DataFrame) -> pd.DataFrame:
    t1 = df[["match_id", "season", "team1", "innings"]].copy()
    t1["team"] = t1.apply(lambda r: r["team1"] if r["innings"] in [1, 2] else None, axis=1)
    # rough: batter teams from innings
    batter_teams = df.groupby(["batter", "season", "match_id"])["batting_team"].first().reset_index()
    batter_teams.columns = ["player", "season", "match_id", "team"]
    best = batter_teams.groupby(["player", "season"])["team"].agg(
        lambda x: x.value_counts().index[0]
    ).reset_index()
    return best


def build_player_seasons(bat, bowl, fld, df):
    bat_r = compute_batting_rating(bat)
    bowl_r = compute_bowling_rating(bowl, fld)

    # overs per match for role inference
    bowl_r["overs_per_match"] = bowl_r["overs"] / bowl_r["matches"].replace(0, 1)

    # Merge
    merged = bat_r.merge(
        bowl_r[["player", "season", "wickets", "economy", "bowling_sr",
                "death_wickets", "bowling_rating", "overs_per_match"]],
        on=["player", "season"], how="outer"
    ).fillna(0)

    # Team
    if "batting_team" in df.columns:
        teams = df.groupby(["batter", "season"])["batting_team"].agg(
            lambda x: x.value_counts().index[0] if len(x) > 0 else "UNK"
        ).reset_index()
        teams.columns = ["player", "season", "team"]
        merged = merged.merge(teams, on=["player", "season"], how="left")
    if "team" not in merged.columns:
        merged["team"] = "UNK"
    merged["team"] = merged["team"].fillna("UNK")

    merged["role"] = merged.apply(infer_role, axis=1)

    # Build output records
    records = []
    for _, row in merged.iterrows():
        bat_r_val = round(float(row.get("batting_rating", 0)), 1)
        bowl_r_val = round(float(row.get("bowling_rating", 0)), 1)

        fs = f"{row['team']} {int(row['season'])}"
        records.append({
            "id": f"{row['player'].lower().replace(' ', '_')}_{row['team'].lower()}_{int(row['season'])}",
            "player": row["player"],
            "season": int(row["season"]),
            "team": row["team"],
            "franchise_season": fs,
            "role": row["role"],
            "batting_rating": bat_r_val,
            "bowling_rating": bowl_r_val,
            "batting": {
                "runs": int(row.get("runs", 0)),
                "avg": round(float(row.get("average", 0)), 1),
                "sr": round(float(row.get("strike_rate", 0)), 1),
                "innings": int(row.get("innings_x", row.get("innings", 0))),
            },
            "bowling": {
                "wickets": int(row.get("wickets", 0)),
                "economy": round(float(row.get("economy", 0)), 2),
                "innings": int(row.get("innings_y", 0)),
            },
            "key_stats": _key_stats(row),
        })

    return records


def _key_stats(row) -> list:
    bat_r = float(row.get("batting_rating", 0))
    bowl_r = float(row.get("bowling_rating", 0))
    stats = []
    if bat_r > 20:
        stats.append(f"{int(row.get('runs', 0))} runs")
        if float(row.get("average", 0)) > 0:
            stats.append(f"{float(row.get('average', 0)):.1f} avg")
    if bowl_r > 20:
        stats.append(f"{int(row.get('wickets', 0))} wickets")
        if float(row.get("economy", 0)) > 0:
            stats.append(f"{float(row.get('economy', 0)):.1f} econ")
    return stats[:2]


def main():
    print("Loading raw Cricsheet data...")
    df = load_raw(RAW_DIR)
    df["season"] = df["season"].astype(str).str[:4].astype(int)
    df = df[df["season"].between(2008, 2023)]

    # Drop Super Over balls if flagged
    if "super_over" in df.columns:
        df = df[df["super_over"].fillna("N") == "N"]

    print(f"Loaded {len(df):,} deliveries across {df['season'].nunique()} seasons")

    print("Aggregating batting...")
    bat = aggregate_batting(df)
    print(f"  {len(bat)} batting player-seasons")

    print("Aggregating bowling...")
    bowl = aggregate_bowling(df)
    print(f"  {len(bowl)} bowling player-seasons")

    print("Computing fielding proxy...")
    fld = fielding_proxy(df)

    print("Building player-season records...")
    records = build_player_seasons(bat, bowl, fld, df)
    print(f"  {len(records)} records total")

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_PATH, "w") as f:
        json.dump(records, f, indent=2)
    print(f"Written to {OUT_PATH}")


if __name__ == "__main__":
    main()
