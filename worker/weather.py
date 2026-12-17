"""Weather worker v0.

Pulls the NWS gridpoint forecast for every venue in data/venues.json and writes
hourly "feels like" (apparent temperature, F) and a 0-100 storm-risk score to
data/weather/latest.json. The web app reads only that file.

Storm risk v0 = max(probability of thunder, 0.6 * probability of precipitation).
Later phases blend in the rain engine, #stormwatch and bias-corrected HRRR/NBM.

Usage: python3 worker/weather.py [--addons jacksonville]
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UA = {"User-Agent": "florida-trip-planner (weather worker)", "Accept": "application/geo+json"}
DUR = re.compile(r"P(?:(\d+)D)?(?:T(?:(\d+)H)?)?")


def get(url: str, tries: int = 3) -> dict:
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return json.load(r)
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(2 * (i + 1))
    raise RuntimeError("unreachable")


def expand(series: dict) -> dict[str, float]:
    """Turn NWS validTime intervals ('2026-12-17T21:00:00+00:00/PT3H') into hourly UTC keys."""
    out: dict[str, float] = {}
    for v in series.get("values", []):
        if v["value"] is None:
            continue
        start_s, dur_s = v["validTime"].split("/")
        start = datetime.fromisoformat(start_s).astimezone(timezone.utc)
        m = DUR.fullmatch(dur_s)
        hours = int(m.group(1) or 0) * 24 + int(m.group(2) or 0) if m else 1
        for h in range(max(hours, 1)):
            out[(start + timedelta(hours=h)).strftime("%Y-%m-%dT%H:00Z")] = v["value"]
    return out


def c_to_f(c: float) -> float:
    return round(c * 9 / 5 + 32, 1)


def venue_forecast(lat: float, lon: float) -> list[dict]:
    pts = get(f"https://api.weather.gov/points/{lat},{lon}")["properties"]
    grid = get(pts["forecastGridData"])["properties"]
    feels = expand(grid["apparentTemperature"])
    pop = expand(grid["probabilityOfPrecipitation"])
    thunder = expand(grid.get("probabilityOfThunder", {}))
    wdir = expand(grid["windDirection"])
    wspd = expand(grid["windSpeed"])  # km/h
    sky = expand(grid["skyCover"])
    rows = []
    for t in sorted(feels):
        p = pop.get(t, 0)
        rows.append({
            "t": t,
            "feels_f": c_to_f(feels[t]),
            "storm": round(max(thunder.get(t, 0), 0.6 * p)),
            "pop": p,
            "wind_dir": wdir.get(t),
            "wind_mph": round(wspd[t] * 0.621, 1) if t in wspd else None,
            "sky": sky.get(t),
        })
    return rows


def venues(addons: list[str]) -> list[dict]:
    cat = json.loads((ROOT / "data/venues.json").read_text())
    vs = list(cat["parks"]) + [dict(g, type="golf") for g in cat["golf"]]
    for a in addons:
        vs += cat["addons"].get(a, [])
    return vs


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--addons", nargs="*", default=[])
    args = ap.parse_args()
    out = {"generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "source": "NWS gridpoints", "venues": {}}
    failed = []
    for v in venues(args.addons):
        try:
            out["venues"][v["id"]] = {"name": v["name"], "hours": venue_forecast(v["lat"], v["lon"])}
        except Exception as e:  # keep going; one venue failing should not blank the plan
            failed.append(f"{v['id']}: {e}")
    dest = ROOT / "data/weather/latest.json"
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(json.dumps(out, indent=1))
    print(f"wrote {len(out['venues'])} venues -> {dest}")
    for f in failed:
        print("FAILED", f, file=sys.stderr)
    return 1 if failed and not out["venues"] else 0


if __name__ == "__main__":
    sys.exit(main())
