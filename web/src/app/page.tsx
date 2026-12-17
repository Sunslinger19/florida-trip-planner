import { readFile } from "node:fs/promises";
import path from "node:path";
import { Suspense } from "react";
import { connection } from "next/server";
import Planner from "./Planner";
import type { Catalog, Weather } from "@/lib/types";

// Data lives at the repo root (../data), written by worker/weather.py.
const DATA = path.join(process.cwd(), "..", "data");

async function load<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path.join(DATA, file), "utf8")) as T;
  } catch {
    return fallback;
  }
}

export default function Page() {
  return (
    <Suspense fallback={<p style={{ padding: 24 }}>Loading forecast…</p>}>
      <PlannerWithData />
    </Suspense>
  );
}

// Read data per request so a fresh worker run shows up without a rebuild.
async function PlannerWithData() {
  await connection();
  const catalog = await load<Catalog>("venues.json", { parks: [], golf: [], resorts: {}, addons: { jacksonville: [] } });
  const weather = await load<Weather>("weather/latest.json", { generated: "never", source: "none", venues: {} });
  return <Planner catalog={catalog} weather={weather} />;
}
