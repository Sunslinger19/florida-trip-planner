import { localParts } from "./scheduler";
import type { Hour, Venue, Weather } from "./types";

// Browser-side copy of worker/weather.py for the one-file tester build: the forecast is fetched
// straight from the National Weather Service (CORS-enabled), so the file stays live with no server.
const CACHE_KEY = "ftp.wx.v1";
const CACHE_MIN = 30;
const WINTER = new Set([11, 12, 1, 2, 3]);
const WINTER_BIAS_F: Record<string, number> = { KISM: 0.4, KMCO: 0.6 };

type Series = { values?: { validTime: string; value: number | null }[] };

function expand(series: Series | undefined): Map<string, number> {
  const out = new Map<string, number>();
  for (const v of series?.values ?? []) {
    if (v.value === null) continue;
    const [startS, durS] = v.validTime.split("/");
    const m = /P(?:(\d+)D)?(?:T(?:(\d+)H)?)?/.exec(durS ?? "");
    const hours = Math.max(1, m ? Number(m[1] ?? 0) * 24 + Number(m[2] ?? 0) : 1);
    const start = new Date(startS).getTime();
    for (let h = 0; h < hours; h++) out.set(new Date(start + h * 3600_000).toISOString().slice(0, 13) + ":00Z", v.value);
  }
  return out;
}

type Grid = Record<string, Series | undefined>;

async function fetchGrid(url: string): Promise<Grid> {
  const res = await fetch(url, { headers: { Accept: "application/geo+json" } });
  if (!res.ok) throw new Error(`NWS ${res.status}`);
  return (await res.json()).properties;
}

async function venueHours(v: Venue, grids: Map<string, Promise<Grid>>): Promise<Hour[]> {
  // Several venues share a forecast grid cell, so fetch each cell once.
  if (!grids.has(v.nws_grid!)) grids.set(v.nws_grid!, fetchGrid(v.nws_grid!));
  const g = await grids.get(v.nws_grid!)!;
  const feels = expand(g.apparentTemperature);
  const pop = expand(g.probabilityOfPrecipitation);
  const thunder = expand(g.probabilityOfThunder);
  const wdir = expand(g.windDirection);
  const wspd = expand(g.windSpeed);
  const sky = expand(g.skyCover);
  const asos = v.asos ?? "KISM";
  return [...feels.keys()].sort().map((t) => {
    const p = pop.get(t) ?? 0;
    const lp = localParts(t);
    const month = Number(lp.date.slice(5, 7));
    const bias = WINTER.has(month) && lp.hour >= 10 && lp.hour < 18 ? (WINTER_BIAS_F[asos] ?? 0) : 0;
    return {
      t,
      feels_f: Math.round(((feels.get(t)! * 9) / 5 + 32 + bias) * 10) / 10,
      storm: Math.round(Math.max(thunder.get(t) ?? 0, 0.6 * p)),
      pop: p,
      wind_dir: wdir.get(t) ?? null,
      wind_mph: wspd.has(t) ? Math.round(wspd.get(t)! * 6.21) / 10 : null,
      sky: sky.get(t) ?? null,
    };
  });
}

/** Fetch the live forecast for every venue that has an NWS grid URL. Returns null if nothing loaded. */
export async function fetchLiveWeather(venues: Venue[]): Promise<Weather | null> {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY) ?? "null") as { at: number; data: Weather } | null;
    if (cached && Date.now() - cached.at < CACHE_MIN * 60_000) return cached.data;
  } catch {
    // ignore a corrupt cache
  }
  const withGrid = venues.filter((v) => v.nws_grid);
  const grids = new Map<string, Promise<Grid>>();
  const results = await Promise.allSettled(withGrid.map((v) => venueHours(v, grids)));
  const data: Weather = { generated: new Date().toISOString().slice(0, 16) + "Z", source: "NWS gridpoints (live)", venues: {} };
  results.forEach((r, i) => {
    if (r.status === "fulfilled" && r.value.length) data.venues[withGrid[i].id] = { name: withGrid[i].name, hours: r.value };
  });
  if (!Object.keys(data.venues).length) return null;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data }));
  } catch {
    // storage full: carry on without caching
  }
  return data;
}
