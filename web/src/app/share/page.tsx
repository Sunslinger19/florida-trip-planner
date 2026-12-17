import { Suspense } from "react";
import Planner from "../Planner";
import { loadCatalog, loadWaits, loadWeather } from "@/lib/data";
import { decodeTrip } from "@/lib/share";

export default function SharePage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  return (
    <Suspense fallback={<p style={{ padding: 24 }}>Loading trip…</p>}>
      <Shared searchParams={searchParams} />
    </Suspense>
  );
}

async function Shared({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  const trip = t ? decodeTrip(t) : null;
  if (!trip) return <p style={{ padding: 24 }}>This share link is missing or broken. Ask the planner for a new one.</p>;
  const [catalog, weather, waits] = await Promise.all([loadCatalog(), loadWeather(), loadWaits()]);
  return <Planner catalog={catalog} weather={weather} waits={waits} shared={trip} />;
}
