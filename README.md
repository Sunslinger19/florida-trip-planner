# Florida Trip Planner

Weather-aware Walt Disney World area trip planner: a full pre-trip itinerary plus live in-park replanning around "feels like" heat and storm risk.

- Scope: https://claude.ai/artifact/GgNzL3ZgQ72HLc1g3xEFJC
- Core: Orlando (parks, resorts, golf, shopping, spa)
- Optional add-on: Jacksonville (EverBank Stadium game day)
- Seed catalog: `data/venues.json` (coordinates approximate, verify before use)

## Run it

```bash
python3 worker/weather.py --addons jacksonville --every 60   # hourly weather -> data/weather/latest.json
python3 worker/waits.py --every 10                           # ride waits -> data/waits/latest.json
cd web && npm install && npm run dev               # http://localhost:3000
```

## What it does

- **Weather worker** (`worker/weather.py`): hourly feels-like (°F) and storm risk (0–100) per park, golf course and EverBank Stadium. NWS gridpoints (~7 days) blended with NBM station thunder probability, plus a small winter warm-bias correction (see below).
- **Wait-time collector** (`worker/waits.py`): current posted waits for the four parks from Queue-Times.com, with history kept for crowd forecasts.
- **Scheduler** (`web/src/lib/scheduler.ts`): Jacksonville game day is a fixed anchor, golf gets the best 5-hour morning, and each park gets the best remaining day. It is live: past days are frozen and today only schedules the hours left. Past the forecast horizon it uses typical mid-January conditions (approximate).
- **Planner page**: trip inputs, a day-by-day plan, an hour-by-hour view with a call for each hour, and longest current waits on today's park. Refreshes every 15 minutes.
- **Share link** (`/share?t=…`): a read-only view of the trip, encoded in the link, with no account needed.

## Bias check (`research/nbm_bias_winter.py`)

This compares the NBM day-ahead high with the observed ASOS high, Dec 2025 to Feb 2026, 90 days per station:

| Station | Mean obs − forecast | MAE | Within 2°F |
| --- | --- | --- | --- |
| KISM (closest to parks) | +0.4°F (Jan +0.65) | 1.3°F | 84% |
| KMCO | +0.6°F (Jan +1.0) | 1.5°F | 81% |

NBM is close to unbiased here in winter, so the correction is small and daytime-only.

Not yet: accounts, HRRR direct feed, rain engine and #stormwatch (built for KXRAIN cities, not Orlando), dining and booking windows.
