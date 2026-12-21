"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import DayView from "./DayView";
import GolfLink from "./GolfLink";
import GolfTab from "./GolfTab";
import JaguarsTab from "./JaguarsTab";
import { encodeTrip } from "@/lib/share";
import { localParts } from "@/lib/scheduler";
import { buildPlan } from "@/lib/scheduler";
import { guestsOnly } from "@/lib/types";
import type { Catalog, GolfExtras, GolfReviews, Jaguars, Tolerance, TripInput, Waits, Weather } from "@/lib/types";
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

const REFRESH_MIN = 15;

export default function Planner({ catalog, weather, waits, reviews, extras, jaguars, shared }: { catalog: Catalog; weather: Weather; waits: Waits; reviews: GolfReviews; extras: GolfExtras; jaguars: Jaguars | null; shared?: TripInput }) {
  const [tab, setTab] = useState<"plan" | "golf" | "jaguars">("plan");
  const [trip, setTrip] = useState<TripInput>(shared ? { ...DEFAULT, ...shared } : DEFAULT);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [now, setNow] = useState<{ date: string; hour: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const router = useRouter();

  // Live mode: refetch weather from the server and replan every 15 minutes.
  useEffect(() => {
    const tick = () => setNow(localParts(new Date().toISOString().slice(0, 13) + ":00Z"));
    tick();
    const id = setInterval(() => { tick(); router.refresh(); }, REFRESH_MIN * 60_000);
    return () => clearInterval(id);
  }, [router]);

  useEffect(() => {
    if (shared) return;
    const saved = localStorage.getItem(KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from localStorage
    if (saved) setTrip({ ...DEFAULT, ...JSON.parse(saved) });
    setLoaded(true);
  }, [shared]);
  useEffect(() => {
    if (loaded && !shared) localStorage.setItem(KEY, JSON.stringify(trip));
  }, [trip, loaded, shared]);

  const share = async () => {
    await navigator.clipboard.writeText(`${location.origin}/share?t=${encodeTrip(trip)}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const plan = useMemo(() => buildPlan(trip, weather, catalog, now), [trip, weather, catalog, now]);
  const set = <K extends keyof TripInput>(k: K, v: TripInput[K]) => setTrip((t) => ({ ...t, [k]: v }));
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const resorts = Object.entries(catalog.resorts).filter(([k, v]) => !k.startsWith("_") && Array.isArray(v)) as [string, string[]][];

  return (
    <main className={s.main}>
      <h1>Florida Trip Planner</h1>
      <p className={s.sub}>
        Weather from {weather.source}, updated {weather.generated}. Days past the forecast range use typical mid-January conditions.
      </p>

      {shared ? (
        <p className={s.sub}>Read-only view of a shared trip. Refreshes with new weather every {REFRESH_MIN} minutes.</p>
      ) : (
        <button className={s.toggle} onClick={share}>{copied ? "Link copied" : "Copy read-only share link"}</button>
      )}

      <nav className={s.tabs}>
        <button className={tab === "plan" ? s.active : undefined} onClick={() => setTab("plan")}>Plan</button>
        <button className={tab === "golf" ? s.active : undefined} onClick={() => setTab("golf")}>Golf</button>
        {jaguars && <button className={tab === "jaguars" ? s.active : undefined} onClick={() => setTab("jaguars")}>Jaguars game</button>}
      </nav>

      {tab === "jaguars" && jaguars && (
        <JaguarsTab data={jaguars} trip={trip} weather={weather}
          onAddToPlan={(date) => {
            if (shared) return;
            setTrip((t) => ({ ...t, jacksonville: { enabled: true, gameDate: date }, end: t.end < date ? date : t.end }));
          }} />
      )}

      {tab === "golf" && <GolfTab catalog={catalog} reviews={reviews} extras={extras} trip={trip} weather={weather} />}

      {tab === "plan" && !shared && <section className={s.form}>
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
              <GolfLink course={g} /> <span className={s.tier}>{g.tier}</span>
              {guestsOnly(extras.courses[g.id]) && <span className={s.warnTag}>guests only</span>}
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
      </section>}

      {tab === "plan" && <section className={s.plan}>
        {plan.map((d) => (
          <article key={d.date} className={s.day}>
            <h2>
              {fmtDate(d.date)} <span className={s.tag}>{d.source === "forecast" ? "forecast" : "typical"}</span>
              {now?.date === d.date && <span className={s.live}> · today, live</span>}
            </h2>
            {d.blocks.filter((b) => b.endHour > b.startHour).map((b, i) => (
              <div key={i} className={s.block}>
                <div className={s.when}>{fmtHour(b.startHour)}–{fmtHour(b.endHour)}</div>
                <div>
                  <strong>
                    {catalog.golf.some((g) => g.id === b.venue)
                      ? <>Golf: <GolfLink course={catalog.golf.find((g) => g.id === b.venue)!} /></>
                      : b.label}
                  </strong>
                  {b.feels && <div className={s.meta}>Feels like {b.feels[0]}–{b.feels[1]}°F · storm risk {b.stormPeak}%</div>}
                  {b.notes.map((n) => <div key={n} className={s.note}>{n}</div>)}
                  {guestsOnly(extras.courses[b.venue]) && <div className={s.note}>Access: {extras.courses[b.venue].access}</div>}
                  {now?.date === d.date && waits.parks[b.venue]?.length ? (
                    <div className={s.meta}>
                      Longest waits now:{" "}
                      {waits.parks[b.venue].filter((r) => r.open && r.wait).slice(0, 3).map((r) => `${r.name} ${r.wait} min`).join(" · ")}
                      <span className={s.attrib}> (Powered by Queue-Times.com)</span>
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
            <button className={s.toggle} onClick={() => setOpen(open === d.date ? null : d.date)}>
              {open === d.date || now?.date === d.date ? "Hide hours" : "Hour by hour"}
            </button>
            {(open === d.date || (open === null && now?.date === d.date)) && (
              <DayView day={d} trip={trip} weather={weather} nowHour={now?.date === d.date ? now.hour : null} />
            )}
          </article>
        ))}
      </section>}
    </main>
  );
}
