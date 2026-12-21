import { Suspense } from "react";
import Planner from "../Planner";
import { loadCatalog, loadExtras, loadJaguars, loadPreviews, loadReviews, loadWaits, loadWeather } from "@/lib/data";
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
  const [catalog, weather, waits, reviews, extras, jaguars, previews] = await Promise.all([loadCatalog(), loadWeather(), loadWaits(), loadReviews(), loadExtras(), loadJaguars(), loadPreviews()]);
  return <Planner catalog={catalog} weather={weather} waits={waits} reviews={reviews} extras={extras} jaguars={jaguars} previews={previews} shared={trip} />;
}
