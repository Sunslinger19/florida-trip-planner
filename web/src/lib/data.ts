import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Catalog, GolfExtras, GolfReviews, Jaguars, Previews, Waits, Weather } from "./types";

// Data lives at the repo root (../data), written by worker/weather.py.
const DATA = path.join(process.cwd(), "..", "data");

async function load<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path.join(DATA, file), "utf8")) as T;
  } catch {
    return fallback;
  }
}

export const loadCatalog = () => load<Catalog>("venues.json", { parks: [], golf: [], resorts: {}, addons: { jacksonville: [] } });
export const loadWeather = () => load<Weather>("weather/latest.json", { generated: "never", source: "none", venues: {} });
export const loadWaits = () => load<Waits>("waits/latest.json", { generated: "never", source: "none", parks: {} });
export const loadReviews = () => load<GolfReviews>("golf_reviews.json", { _retrieved: "never", courses: {} });
export const loadExtras = () => load<GolfExtras>("golf_extra.json", { courses: {} });
export const loadJaguars = () => load<Jaguars | null>("jaguars.json", null);
export const loadPreviews = () => load<Previews>("golf_previews.json", { courses: {} });
