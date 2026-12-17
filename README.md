# Florida Trip Planner

Weather-aware Walt Disney World area trip planner: a full pre-trip itinerary plus live in-park replanning around "feels like" heat and storm risk.

- Scope: https://claude.ai/artifact/GgNzL3ZgQ72HLc1g3xEFJC
- Core: Orlando (parks, resorts, golf, shopping, spa)
- Optional add-on: Jacksonville (EverBank Stadium game day)
- Seed catalog: `data/venues.json` (coordinates approximate, verify before use)

## Run it

```bash
python3 worker/weather.py --addons jacksonville   # writes data/weather/latest.json from NWS gridpoints
cd web && npm install && npm run dev               # http://localhost:3000
```

## What v0 does

- **Weather worker** (`worker/weather.py`): hourly feels-like (°F) and storm risk (0–100) for every park, golf course and the Jacksonville stadium, from the NWS gridpoint forecast (about 7 days out).
- **Scheduler** (`web/src/lib/scheduler.ts`): Jacksonville game day is a fixed anchor; golf goes in the best 5-hour morning window across free days; each park gets the free day with the best 9 AM–9 PM conditions. Past the forecast horizon it uses typical mid-January conditions (approximate).
- **Planner page**: dates, travelers and ages, heat and cold tolerance, resort, parks, golf rounds and courses, and the Jacksonville add-on. Saved in the browser until accounts land.

Not yet: accounts and share links, wait times, rain engine and #stormwatch blend, bias correction, dining and booking windows.
