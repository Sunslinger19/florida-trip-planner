"""Weather worker v0.

Pulls the NWS gridpoint forecast for every venue in data/venues.json and writes
hourly "feels like" (apparent temperature, F) and a 0-100 storm-risk score to
data/weather/latest.json. The web app reads only that file.

Storm risk = max(NWS probability of thunder, NBM station 3-hour thunder probability
(NBS t03 via IEM), 0.6 * probability of precipitation).

Feels-like gets a small station warm-bias correction from research/nbm_bias_winter.py
(NBM day-ahead highs, Dec 2025 - Feb 2026: KISM +0.4 F, KMCO +0.6 F mean obs minus forecast).
It applies to daytime hours only and is validated for winter only.

Usage: python3 worker/weather.py [--addons jacksonville] [--every 60]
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
# Winter (Nov-Mar) mean observed-minus-NBM high, F. Applied 10 AM-6 PM local. 0 where unmeasured.
WINTER_BIAS_F = {"KISM": 0.4, "KMCO": 0.6}
WINTER_MONTHS = {11, 12, 1, 2, 3}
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


def nbs_thunder(icao: str) -> dict[str, float]:
    """NBM station 3-hour thunder probability (t03), spread over the 3 hours ending at ftime."""
    url = f"https://mesonet.agron.iastate.edu/api/1/mos.json?station={icao}&model=NBS"
    out: dict[str, float] = {}
    for r in get(url).get("data", []):
        if r.get("t03") is None:
            continue
        end = datetime.fromisoformat(r["ftime_utc"][:19]).replace(tzinfo=timezone.utc)
        for h in range(3):
            out[(end - timedelta(hours=h)).strftime("%Y-%m-%dT%H:00Z")] = r["t03"]
    return out


def local_hour(t: str) -> tuple[int, int]:
    """(month, hour) in Orlando local time; fixed EST offset is fine for the winter-only bias."""
    d = datetime.strptime(t, "%Y-%m-%dT%H:00Z") - timedelta(hours=5)
    return d.month, d.hour


def venue_forecast(lat: float, lon: float, asos: str, nbs: dict[str, dict[str, float]]) -> list[dict]:
    pts = get(f"https://api.weather.gov/points/{lat},{lon}")["properties"]
    grid = get(pts["forecastGridData"])["properties"]
    feels = expand(grid["apparentTemperature"])
    pop = expand(grid["probabilityOfPrecipitation"])
    thunder = expand(grid.get("probabilityOfThunder", {}))
    wdir = expand(grid["windDirection"])
    wspd = expand(grid["windSpeed"])  # km/h
    sky = expand(grid["skyCover"])
    t03 = nbs.get(asos, {})
    rows = []
    for t in sorted(feels):
        p = pop.get(t, 0)
        month, hour = local_hour(t)
        bias = WINTER_BIAS_F.get(asos, 0) if month in WINTER_MONTHS and 10 <= hour < 18 else 0
        rows.append({
            "t": t,
            "feels_f": round(c_to_f(feels[t]) + bias, 1),
            "storm": round(max(thunder.get(t, 0), t03.get(t, 0), 0.6 * p)),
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
    ap.add_argument("--every", type=int, default=0, help="minutes between runs; 0 = run once")
    args = ap.parse_args()
    while True:
        rc = run_once(args.addons)
        if not args.every:
            return rc
        time.sleep(args.every * 60)


def run_once(addons: list[str]) -> int:
    out = {"generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "source": "NWS gridpoints + NBM station thunder", "venues": {}}
    failed = []
    vs = venues(addons)
    nbs: dict[str, dict[str, float]] = {}
    for icao in sorted({v.get("asos", "KISM") for v in vs}):
        try:
            nbs[icao] = nbs_thunder(icao)
        except Exception as e:  # thunder blend is additive; carry on without it
            failed.append(f"NBS {icao}: {e}")
    for v in vs:
        try:
            out["venues"][v["id"]] = {"name": v["name"], "hours": venue_forecast(v["lat"], v["lon"], v.get("asos", "KISM"), nbs)}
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
