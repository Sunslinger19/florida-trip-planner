"use client";

import { useEffect, useMemo, useState } from "react";
import { buildPlan } from "@/lib/scheduler";
import type { Catalog, Tolerance, TripInput, Weather } from "@/lib/types";
import s from "./page.module.css";

const KEY = "ftp.trip.v1";

const DEFAULT: TripInput = {
  start: "2027-01-14",
  end: "2027-01-18",
  travelers: [{ age: 31 }, { age: 31 }, { age: 31 }],
  heat: "medium",
  cold: "medium",
  resort: "",
  parks: ["mk", "ep"],
  golfRounds: 1,
  golfCourses: ["palm"],
  jacksonville: { enabled: false, gameDate: "2027-01-17" },
};

const fmtHour = (h: number) => `${((h + 11) % 12) + 1} ${h < 12 ? "AM" : "PM"}`;
const fmtDate = (d: string) =>
  new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

export default function Planner({ catalog, weather }: { catalog: Catalog; weather: Weather }) {
  const [trip, setTrip] = useState<TripInput>(DEFAULT);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from localStorage
    if (saved) setTrip({ ...DEFAULT, ...JSON.parse(saved) });
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) localStorage.setItem(KEY, JSON.stringify(trip));
  }, [trip, loaded]);

  const plan = useMemo(() => buildPlan(trip, weather, catalog), [trip, weather, catalog]);
  const set = <K extends keyof TripInput>(k: K, v: TripInput[K]) => setTrip((t) => ({ ...t, [k]: v }));
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const resorts = Object.entries(catalog.resorts).filter(([k, v]) => !k.startsWith("_") && Array.isArray(v)) as [string, string[]][];

  return (
    <main className={s.main}>
      <h1>Florida Trip Planner</h1>
      <p className={s.sub}>
        Weather from {weather.source}, updated {weather.generated}. Days past the forecast range use typical mid-January conditions.
      </p>

      <section className={s.form}>
        <label>Arrive <input type="date" value={trip.start} onChange={(e) => set("start", e.target.value)} /></label>
        <label>Leave <input type="date" value={trip.end} onChange={(e) => set("end", e.target.value)} /></label>
        <label>
          Travelers
          <input type="number" min={1} max={12} value={trip.travelers.length}
            onChange={(e) => set("travelers", Array.from({ length: Number(e.target.value) || 1 }, (_, i) => trip.travelers[i] ?? { age: 30 }))} />
        </label>
        <div className={s.row}>
          Ages
          {trip.travelers.map((t, i) => (
            <input key={i} type="number" min={0} max={99} className={s.age} value={t.age}
              onChange={(e) => set("travelers", trip.travelers.map((x, j) => (j === i ? { age: Number(e.target.value) } : x)))} />
          ))}
        </div>
        {(["heat", "cold"] as const).map((k) => (
          <label key={k}>
            {k === "heat" ? "Heat tolerance" : "Cold tolerance"}
            <select value={trip[k]} onChange={(e) => set(k, e.target.value as Tolerance)}>
              <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
            </select>
          </label>
        ))}
        <label>
          Resort
          <select value={trip.resort} onChange={(e) => set("resort", e.target.value)}>
            <option value="">Choose…</option>
            {resorts.map(([tier, names]) => (
              <optgroup key={tier} label={tier.replace("_", " ")}>
                {names.map((n) => <option key={n}>{n}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <fieldset>
          <legend>Parks (in priority order)</legend>
          {catalog.parks.map((p) => (
            <label key={p.id} className={s.check}>
              <input type="checkbox" checked={trip.parks.includes(p.id)} onChange={() => set("parks", toggle(trip.parks, p.id))} /> {p.name}
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>Golf</legend>
          <label>Rounds <input type="number" min={0} max={7} value={trip.golfRounds} onChange={(e) => set("golfRounds", Number(e.target.value))} /></label>
          {catalog.golf.map((g) => (
            <label key={g.id} className={s.check}>
              <input type="checkbox" checked={trip.golfCourses.includes(g.id)} onChange={() => set("golfCourses", toggle(trip.golfCourses, g.id))} />{" "}
              {g.name} <span className={s.tier}>{g.tier}</span>
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>Jacksonville add-on</legend>
          <label className={s.check}>
            <input type="checkbox" checked={trip.jacksonville.enabled}
              onChange={(e) => set("jacksonville", { ...trip.jacksonville, enabled: e.target.checked })} /> Include a Jaguars game
          </label>
          {trip.jacksonville.enabled && (
            <label>Game date <input type="date" value={trip.jacksonville.gameDate}
              onChange={(e) => set("jacksonville", { ...trip.jacksonville, gameDate: e.target.value })} /></label>
          )}
        </fieldset>
      </section>

      <section className={s.plan}>
        {plan.map((d) => (
          <article key={d.date} className={s.day}>
            <h2>{fmtDate(d.date)} <span className={s.tag}>{d.source === "forecast" ? "forecast" : "typical"}</span></h2>
            {d.blocks.map((b, i) => (
              <div key={i} className={s.block}>
                <div className={s.when}>{fmtHour(b.startHour)}–{fmtHour(b.endHour)}</div>
                <div>
                  <strong>{b.label}</strong>
                  {b.feels && <div className={s.meta}>Feels like {b.feels[0]}–{b.feels[1]}°F · storm risk {b.stormPeak}%</div>}
                  {b.notes.map((n) => <div key={n} className={s.note}>{n}</div>)}
                </div>
              </div>
            ))}
          </article>
        ))}
      </section>
    </main>
  );
}
