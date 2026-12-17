"""Ride wait-time collector.

Pulls current posted waits for the four Walt Disney World parks from Queue-Times
(https://queue-times.com/pages/api, attribution required: "Powered by Queue-Times.com")
and writes data/waits/latest.json for the web app. Each run also appends to
data/waits/history.jsonl, which later feeds crowd forecasts.

Usage: python3 worker/waits.py [--every 10]
"""
from __future__ import annotations

import argparse
import json
import sys
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# Queue-Times park ids; confirm against https://queue-times.com/parks.json on first run.
PARKS = {"mk": 6, "ep": 5, "hs": 7, "ak": 8}


def fetch(qt_id: int) -> list[dict]:
    url = f"https://queue-times.com/parks/{qt_id}/queue_times.json"
    req = urllib.request.Request(url, headers={"User-Agent": "florida-trip-planner (waits)"})
    with urllib.request.urlopen(req, timeout=30) as r:
        data = json.load(r)
    rides = list(data.get("rides", []))
    for land in data.get("lands", []):
        rides += land.get("rides", [])
    return [
        {"name": r["name"], "wait": r.get("wait_time"), "open": bool(r.get("is_open")), "updated": r.get("last_updated")}
        for r in rides
    ]


def run_once() -> int:
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ")
    out = {"generated": now, "source": "Queue-Times.com", "parks": {}}
    failed = []
    for pid, qt in PARKS.items():
        try:
            out["parks"][pid] = sorted(fetch(qt), key=lambda r: -(r["wait"] or 0))
        except Exception as e:
            failed.append(f"{pid}: {e}")
    dest = ROOT / "data/waits"
    dest.mkdir(parents=True, exist_ok=True)
    (dest / "latest.json").write_text(json.dumps(out, indent=1))
    with (dest / "history.jsonl").open("a") as f:
        f.write(json.dumps(out) + "\n")
    print(f"wrote waits for {len(out['parks'])} parks")
    for x in failed:
        print("FAILED", x, file=sys.stderr)
    return 1 if failed and not out["parks"] else 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--every", type=int, default=0, help="minutes between runs; 0 = run once")
    args = ap.parse_args()
    while True:
        rc = run_once()
        if not args.every:
            return rc
        time.sleep(args.every * 60)


if __name__ == "__main__":
    sys.exit(main())
