import { Suspense } from "react";
import { connection } from "next/server";
import Planner from "./Planner";
import { loadCatalog, loadExtras, loadReviews, loadWaits, loadWeather } from "@/lib/data";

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
  const [catalog, weather, waits, reviews, extras] = await Promise.all([loadCatalog(), loadWeather(), loadWaits(), loadReviews(), loadExtras()]);
  return <Planner catalog={catalog} weather={weather} waits={waits} reviews={reviews} extras={extras} />;
}
