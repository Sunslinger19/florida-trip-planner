"""Winter bias check: NBM (NBE text, day-ahead) daily high vs observed ASOS high.

Station days Dec 2025 - Feb 2026 at KMCO and KISM. For each local day D, takes the
latest NBE run issued between 11Z and 14Z on D-1 and its max-temp (txn at 00Z D+1),
then compares with the IEM daily summary max_tmpf for D.

Writes research/out/nbm_bias_winter.json. Run: python3 research/nbm_bias_winter.py
"""
import csv
import io
import json
import statistics as st
import urllib.request
from collections import defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path

IEM = "https://mesonet.agron.iastate.edu"
STATIONS = {"KMCO": "MCO", "KISM": "ISM"}
STS, ETS = "2025-11-30T00:00Z", "2026-03-02T00:00Z"
OUT = Path(__file__).resolve().parent / "out" / "nbm_bias_winter.json"


def get(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": "florida-trip-planner research"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read().decode()


def forecasts(icao: str) -> dict[date, float]:
    text = get(f"{IEM}/cgi-bin/request/mos.py?station={icao}&model=NBE&sts={STS}&ets={ETS}&format=csv")
    best: dict[date, tuple[datetime, float]] = {}
    for row in csv.DictReader(io.StringIO(text)):
        if not row.get("txn"):
            continue
        rt = datetime.fromisoformat(row["runtime"][:16])
        ft = datetime.fromisoformat(row["ftime"][:16])
        if ft.hour != 0:  # 00Z txn = daytime max of the previous local day
            continue
        d = (ft - timedelta(days=1)).date()
        if rt.date() != d - timedelta(days=1) or not 11 <= rt.hour <= 14:
            continue
        if d not in best or rt > best[d][0]:
            best[d] = (rt, float(row["txn"]))
    return {d: v for d, (_, v) in best.items()}


def observed(sid: str) -> dict[date, float]:
    obs = {}
    for yr, mo in [(2025, 12), (2026, 1), (2026, 2)]:
        data = json.loads(get(f"{IEM}/api/1/daily.json?station={sid}&network=FL_ASOS&year={yr}&month={mo}"))["data"]
        for r in data:
            if r["max_tmpf"] is not None and not r.get("tmpf_est"):
                obs[date.fromisoformat(r["date"])] = float(r["max_tmpf"])
    return obs


def main() -> None:
    result = {}
    for icao, sid in STATIONS.items():
        fc, ob = forecasts(icao), observed(sid)
        errs = [ob[d] - fc[d] for d in sorted(fc) if d in ob]
        by_month = defaultdict(list)
        for d in sorted(fc):
            if d in ob:
                by_month[d.strftime("%Y-%m")].append(ob[d] - fc[d])
        result[icao] = {
            "n": len(errs),
            "mean_obs_minus_fc_F": round(st.mean(errs), 2),
            "median_F": round(st.median(errs), 2),
            "mae_F": round(st.mean(abs(e) for e in errs), 2),
            "pct_within_2F": round(100 * sum(abs(e) <= 2 for e in errs) / len(errs), 1),
            "by_month_mean_F": {m: round(st.mean(v), 2) for m, v in by_month.items()},
        }
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(result, indent=1))
    print(json.dumps(result, indent=1))


if __name__ == "__main__":
    main()
