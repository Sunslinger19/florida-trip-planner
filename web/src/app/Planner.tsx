"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import BudgetTab from "./BudgetTab";
import DayView from "./DayView";
import GolfLink, { PreviewsContext } from "./GolfLink";
import GolfTab from "./GolfTab";
import JaguarsTab from "./JaguarsTab";
import { tripBudget } from "@/lib/budget";
import { COMFORT_SCALE, comfort } from "@/lib/comfort";
import { DEFAULT_PICKS, mid, money, type JaxPicks } from "@/lib/jaguars";
import { fetchLiveWeather } from "@/lib/liveWeather";
import { COMFORT, buildPlan, dayHours, localParts, typicalFeels } from "@/lib/scheduler";
import { encodeTrip } from "@/lib/share";
import { guestsOnly } from "@/lib/types";
import type { Catalog, DayPlan, GolfExtras, GolfReviews, Jaguars, Previews, Tolerance, TripInput, Waits, Weather } from "@/lib/types";
import s from "./page.module.css";

const KEY = "ftp.trip.v1";
const REFRESH_MIN = 15;
const STRIP_HOURS = Array.from({ length: 16 }, (_, i) => i + 7); // 7 AM to 10 PM
const ICON: Record<string, string> = { mk: "🏰", ep: "🌐", hs: "🎬", ak: "🦁", ds: "🛍️", everbank: "🏈" };
const NO_PREVIEWS: Previews = { courses: {} };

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

type Tab = "plan" | "golf" | "jaguars" | "budget";
type Now = { date: string; hour: number };

const fmtHour = (h: number) => `${((h + 11) % 12) + 1} ${h < 12 ? "AM" : "PM"}`;
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { ...o, timeZone: "UTC" });
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

/** Feels-like and storm risk for each strip hour of a day at one venue. */
function stripHours(weather: Weather, venue: string, date: string) {
  const hrs = dayHours(weather, venue, date);
  return STRIP_HOURS.map((h) => {
    const x = hrs.get(h);
    return { h, feels: x ? x.feels_f : typicalFeels(h), storm: x ? x.storm : null, live: !!x };
  });
}

/** One plain-language tip for the day, drawn from the hourly feels-like and storm numbers. */
function dayTip(cells: ReturnType<typeof stripHours>, trip: TripInput): string {
  const lo = COMFORT[trip.cold].coldMin;
  const hi = COMFORT[trip.heat].heatMax;
  const stormy = cells.filter((c) => (c.storm ?? 0) >= 40);
  if (stormy.length) return `Storms likely ${fmtHour(stormy[0].h)} to ${fmtHour(stormy[stormy.length - 1].h + 1)}. Save indoor rides, shows and meals for that window.`;
  const morning = cells.filter((c) => c.h <= 10);
  const coldStart = Math.min(...morning.map((c) => c.feels));
  const hot = cells.filter((c) => c.feels > hi);
  if (hot.length) return `Hottest from ${fmtHour(hot[0].h)} to ${fmtHour(hot[hot.length - 1].h + 1)}. Plan shade, water or an indoor break then.`;
  if (coldStart < lo) {
    const warm = cells.find((c) => c.feels >= lo);
    return `Cold start, about ${Math.round(coldStart)}°F early. Wear a layer ${warm ? `until around ${fmtHour(warm.h)}` : "all day"}.`;
  }
  const evening = cells.filter((c) => c.h >= 19);
  if (Math.min(...evening.map((c) => c.feels)) < lo) return "Comfortable day, but it cools off after dark. Bring a layer for the evening.";
  return "Comfortable all day. No weather workarounds needed.";
}

function DayCard({ d, trip, weather, waits, catalog, extras, now, open, onToggle }: {
  d: DayPlan; trip: TripInput; weather: Weather; waits: Waits; catalog: Catalog; extras: GolfExtras; now: Now | null; open: boolean; onToggle: () => void;
}) {
  const blocks = d.blocks.filter((b) => b.endHour > b.startHour);
  const isToday = now?.date === d.date;
  const cells = stripHours(weather, blocks[0]?.venue ?? "mk", d.date);
  const high = Math.round(Math.max(...cells.map((c) => c.feels)));
  const low = Math.round(Math.min(...cells.map((c) => c.feels)));
  const storm = Math.max(...cells.map((c) => c.storm ?? 0));
  const planned = (h: number) => blocks.some((b) => h >= b.startHour && h < b.endHour);
  const short = (label: string) => label.replace(/ \(game day.*\)$/, " game day").replace(/^Open day: .*/, "Open day");

  return (
    <article className={`${s.day} ${isToday ? s.today : ""}`}>
      <div className={s.dayHead}>
        <div className={s.dateBox}>
          <b>{fmt(d.date, { weekday: "short" })}</b>
          <span>{fmt(d.date, { day: "numeric" })}</span>
          <small>{fmt(d.date, { month: "short" })}</small>
        </div>
        <div>
          <div className={s.dayTitle}>{blocks.length ? blocks.map((b) => short(b.label)).join(" + ") : "Nothing planned"}</div>
          <div className={s.daySub}>
            <span className={s.tag}>{d.source === "forecast" ? "Live forecast" : "Typical January"}</span>
            {isToday && <span className={s.live}>Today, live</span>}
            {d.source === "forecast" && <span>Storm risk peaks at {storm}%</span>}
          </div>
        </div>
        <div className={s.dayTemp}>
          <b>{low}–{high}°</b>
          <span>feels like</span>
        </div>
      </div>

      <div className={s.strip} role="img" aria-label={`Hourly feels-like temperature from 7 AM to 10 PM, ${low} to ${high} degrees`}>
        {cells.map((c) => (
          <div key={c.h}
            className={`${s.cell} ${c.live ? "" : s.cellTyp} ${(c.storm ?? 0) >= 40 ? s.cellStorm : ""} ${isToday && now?.hour === c.h ? s.cellNow : ""}`}
            style={{ background: comfort(c.feels).color }}
            title={`${fmtHour(c.h)}: feels ${Math.round(c.feels)}°F (${comfort(c.feels).label.toLowerCase()})${c.storm !== null ? `, storm risk ${c.storm}%` : ", typical"}`}>
            {Math.round(c.feels)}
          </div>
        ))}
      </div>
      <div className={s.strip} aria-hidden>
        {cells.map((c) => <div key={c.h} className={`${s.span} ${planned(c.h) ? s.spanOn : ""}`} />)}
      </div>
      <div className={s.ticks} aria-hidden>
        {cells.map((c) => <span key={c.h}>{(c.h - 7) % 3 === 0 ? fmtHour(c.h) : ""}</span>)}
      </div>

      {blocks.map((b, i) => {
        const course = catalog.golf.find((g) => g.id === b.venue);
        return (
          <div key={i} className={s.block}>
            <div className={s.icon} aria-hidden>{course ? "⛳" : (ICON[b.venue] ?? "📍")}</div>
            <div>
              <strong>{course ? <>Golf: <GolfLink course={course} /></> : b.label}</strong>
              <div className={s.when}>
                {fmtHour(b.startHour)} to {fmtHour(b.endHour)}
                {b.feels && <> · feels {Math.round(b.feels[0])}–{Math.round(b.feels[1])}°F · storm risk {b.stormPeak}%</>}
              </div>
              {b.notes.map((n) => <div key={n} className={s.note}>{n}</div>)}
              {guestsOnly(extras.courses[b.venue]) && <div className={s.note}>Access: {extras.courses[b.venue].access}</div>}
              {isToday && waits.parks[b.venue]?.length ? (
                <div className={s.meta}>
                  Longest waits now:{" "}
                  {waits.parks[b.venue].filter((r) => r.open && r.wait).slice(0, 3).map((r) => `${r.name} ${r.wait} min`).join(" · ")}
                  <span className={s.attrib}> (Powered by Queue-Times.com)</span>
                </div>
              ) : null}
            </div>
          </div>
        );
      })}

      <div className={s.tip}>{dayTip(cells, trip)}</div>
      {blocks.length > 0 && <button className={s.toggle} onClick={onToggle}>{open ? "Hide hour by hour" : "Hour by hour"}</button>}
      {open && <DayView day={d} trip={trip} weather={weather} nowHour={isToday ? now!.hour : null} />}
    </article>
  );
}

export default function Planner({ catalog, weather: serverWeather, waits, reviews, extras, jaguars, previews, shared, standalone }: {
  catalog: Catalog; weather: Weather; waits: Waits; reviews: GolfReviews; extras: GolfExtras; jaguars: Jaguars | null;
  previews?: Previews; shared?: TripInput; /** One-file build: no server, so weather is fetched in the browser. */ standalone?: boolean;
}) {
  const [tab, setTab] = useState<Tab>("plan");
  const [trip, setTrip] = useState<TripInput>(shared ? { ...DEFAULT, ...shared } : DEFAULT);
  const [loaded, setLoaded] = useState(false);
  const [setupOpen, setSetupOpen] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const [now, setNow] = useState<Now | null>(null);
  const [copied, setCopied] = useState(false);
  const [liveWeather, setLiveWeather] = useState<Weather | null>(null);
  const router = useRouter();
  const weather = liveWeather ?? serverWeather;

  // Live mode: refresh the weather and replan every 15 minutes.
  useEffect(() => {
    const venues = [...catalog.parks, ...catalog.golf, ...catalog.addons.jacksonville];
    // The server already sent fresh weather with the page, so only the one-file build fetches on load.
    const tick = (first: boolean) => {
      setNow(localParts(new Date().toISOString().slice(0, 13) + ":00Z"));
      if (standalone) fetchLiveWeather(venues).then((w) => w && setLiveWeather(w));
      else if (!first) router.refresh();
    };
    tick(true);
    const id = setInterval(() => tick(false), REFRESH_MIN * 60_000);
    return () => clearInterval(id);
  }, [router, standalone, catalog]);

  useEffect(() => {
    if (shared) return;
    try {
      const saved = localStorage.getItem(KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from localStorage
      if (saved) setTrip({ ...DEFAULT, ...JSON.parse(saved) });
    } catch {
      // a corrupt save falls back to the default trip
    }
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

  const picks = useMemo<JaxPicks>(() => ({ ...DEFAULT_PICKS, ...trip.jax }), [trip.jax]);
  const setPicks = (p: Partial<JaxPicks>) =>
    setTrip((t) => {
      const jax = { ...DEFAULT_PICKS, ...t.jax, ...p };
      return { ...t, jax, jacksonville: t.jacksonville.enabled ? { ...t.jacksonville, gameDate: jax.date } : t.jacksonville };
    });

  const plan = useMemo(() => buildPlan(trip, weather, catalog, now), [trip, weather, catalog, now]);
  const budget = useMemo(() => tripBudget(trip, catalog, extras, jaguars, picks), [trip, catalog, extras, jaguars, picks]);
  const set = <K extends keyof TripInput>(k: K, v: TripInput[K]) => setTrip((t) => ({ ...t, [k]: v }));
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const resorts = Object.entries(catalog.resorts).filter(([k, v]) => !k.startsWith("_") && Array.isArray(v)) as [string, string[]][];

  // Hero numbers.
  const people = trip.travelers.length;
  const dayCount = Math.max(1, daysBetween(trip.start, trip.end) + 1);
  const toGo = now ? daysBetween(now.date, trip.start) : null;
  const countdown = toGo === null ? { b: "…", l: "days to go" }
    : toGo > 0 ? { b: String(toGo), l: toGo === 1 ? "day to go" : "days to go" }
    : now!.date <= trip.end ? { b: `Day ${1 - toGo}`, l: `of ${dayCount}` }
    : { b: "Done", l: "trip is over" };
  const forecastDays = plan.filter((d) => d.source === "forecast" && (!now || d.date >= now.date));
  const best = forecastDays
    .map((d) => {
      const cells = stripHours(weather, d.blocks[0]?.venue ?? "mk", d.date).filter((c) => c.h >= 9 && c.h < 21);
      const good = cells.filter((c) => c.feels >= COMFORT[trip.cold].coldMin && c.feels <= COMFORT[trip.heat].heatMax && (c.storm ?? 0) < 40).length;
      return { d, good };
    })
    .sort((a, b) => b.good - a.good)[0];
  const parkNames = trip.parks.map((id) => catalog.parks.find((p) => p.id === id)?.name ?? id);
  const summary = [
    `${fmt(trip.start, { month: "short", day: "numeric" })} to ${fmt(trip.end, { month: "short", day: "numeric" })}`,
    `${people} ${people === 1 ? "traveler" : "travelers"}`,
    parkNames.length ? parkNames.join(", ") : "no parks",
    trip.golfRounds ? `${trip.golfRounds} golf ${trip.golfRounds === 1 ? "round" : "rounds"}` : null,
    trip.jacksonville.enabled ? "Jaguars game" : null,
  ].filter(Boolean).join(" · ");

  return (
    <PreviewsContext.Provider value={{ baked: previews ?? NO_PREVIEWS, api: !standalone }}>
      <main className={s.main}>
        <header className={s.hero}>
          <div className={s.heroTop}>
            <span className={s.kicker}>Florida Trip Planner</span>
            <span className={s.heroBtns}>
              {!shared && !standalone && <button className={s.heroBtn} onClick={share}>{copied ? "Link copied" : "Copy share link"}</button>}
              <button className={s.heroBtn} onClick={() => window.print()}>Print or save PDF</button>
            </span>
          </div>
          <h1>{fmt(trip.start, { month: "long", day: "numeric" })} to {fmt(trip.end, { month: "long", day: "numeric", year: "numeric" })}</h1>
          <div className={s.heroLine}>
            {people} {people === 1 ? "traveler" : "travelers"}{trip.resort ? ` at ${trip.resort}` : ""}. Every day is planned around the hours that will feel best.
          </div>
          <div className={s.stats}>
            <div><b>{countdown.b}</b><span>{countdown.l}</span></div>
            <div><b>{dayCount} days</b><span>{plan.filter((d) => d.blocks.some((b) => b.venue !== "ds")).length} with plans set</span></div>
            <div>
              <b>{best ? fmt(best.d.date, { weekday: "short", month: "short", day: "numeric" }) : "72°F"}</b>
              <span>{best ? `best weather, ${best.good} of 12 good hours` : "typical January high"}</span>
            </div>
            <div><b>{budget.total[1] ? `≈${money(mid(budget.total))}` : "–"}</b><span>per person, see Budget</span></div>
          </div>
          <div className={s.heroFoot}>
            {shared ? "Read-only view of a shared trip. " : ""}
            Weather: {weather.source}, updated {weather.generated}. Days beyond the 7-day forecast show typical mid-January conditions.
          </div>
        </header>

        <nav className={s.tabs}>
          {([["plan", "Plan"], ["golf", "Golf"], ...(jaguars ? [["jaguars", "Jaguars game"]] : []), ["budget", "Budget"]] as [Tab, string][]).map(([id, label]) => (
            <button key={id} className={tab === id ? s.active : undefined} onClick={() => setTab(id)}>{label}</button>
          ))}
        </nav>

        {tab === "jaguars" && jaguars && (
          <JaguarsTab data={jaguars} trip={trip} weather={weather} picks={picks} setPicks={setPicks} readOnly={!!shared}
            onAddToPlan={(date) => setTrip((t) => ({ ...t, jacksonville: { enabled: true, gameDate: date }, end: t.end < date ? date : t.end }))} />
        )}

        {tab === "golf" && (
          <GolfTab catalog={catalog} reviews={reviews} extras={extras} trip={trip} weather={weather} readOnly={!!shared}
            onToggleCourse={(id) => setTrip((t) => {
              const golfCourses = toggle(t.golfCourses, id);
              return { ...t, golfCourses, golfRounds: golfCourses.length && !t.golfRounds ? 1 : t.golfRounds };
            })} />
        )}

        {tab === "budget" && <BudgetTab budget={budget} people={people} jaxOn={trip.jacksonville.enabled && !!jaguars} resort={trip.resort} />}

        {tab === "plan" && !shared && (
          <details className={s.setup} open={setupOpen} onToggle={(e) => setSetupOpen(e.currentTarget.open)}>
            <summary>Trip setup <span className={s.setupSum}>{summary}</span></summary>
            <div className={s.form}>
              <div className={s.fieldRow}>
                <label className={s.field}>Arrive <input type="date" value={trip.start} onChange={(e) => e.target.value && set("start", e.target.value)} /></label>
                <label className={s.field}>Leave <input type="date" value={trip.end} min={trip.start} onChange={(e) => e.target.value && set("end", e.target.value)} /></label>
                <label className={s.field}>
                  Travelers
                  <input type="number" min={1} max={12} value={people}
                    onChange={(e) => set("travelers", Array.from({ length: Math.min(12, Math.max(1, Number(e.target.value) || 1)) }, (_, i) => trip.travelers[i] ?? { age: 30 }))} />
                </label>
                <label className={s.field}>
                  Resort
                  <select value={trip.resort} onChange={(e) => set("resort", e.target.value)}>
                    <option value="">Not chosen yet</option>
                    {resorts.map(([tier, names]) => (
                      <optgroup key={tier} label={tier.replace("_", " ")}>
                        {names.map((n) => <option key={n}>{n}</option>)}
                      </optgroup>
                    ))}
                  </select>
                </label>
              </div>
              <div className={s.fieldRow}>
                <div className={s.field}>
                  Ages
                  <div className={s.ages}>
                    {trip.travelers.map((t, i) => (
                      <input key={i} type="number" min={0} max={99} className={s.age} value={t.age} aria-label={`Traveler ${i + 1} age`}
                        onChange={(e) => set("travelers", trip.travelers.map((x, j) => (j === i ? { age: Number(e.target.value) } : x)))} />
                    ))}
                  </div>
                </div>
                {(["heat", "cold"] as const).map((k) => (
                  <label key={k} className={s.field}>
                    {k === "heat" ? "Heat tolerance" : "Cold tolerance"}
                    <select value={trip[k]} onChange={(e) => set(k, e.target.value as Tolerance)}>
                      <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
                    </select>
                  </label>
                ))}
              </div>

              <div className={s.group}>
                <div className={s.groupTitle}>Parks, in the order you tap them</div>
                <div className={s.chips}>
                  {catalog.parks.map((p) => {
                    const i = trip.parks.indexOf(p.id);
                    return (
                      <button key={p.id} type="button" aria-pressed={i >= 0} className={`${s.chip} ${i >= 0 ? s.chipOn : ""}`} onClick={() => set("parks", toggle(trip.parks, p.id))}>
                        {i >= 0 ? <span className={s.order}>{i + 1}</span> : <span aria-hidden>{ICON[p.id]}</span>} {p.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={s.group}>
                <div className={s.groupTitle}>
                  Golf rounds
                  <input type="number" min={0} max={7} value={trip.golfRounds} aria-label="Golf rounds" onChange={(e) => set("golfRounds", Math.max(0, Number(e.target.value)))} />
                  <span style={{ textTransform: "none", fontWeight: 400, letterSpacing: 0 }}>Hover a course for a photo. Compare them on the Golf tab.</span>
                </div>
                <div className={s.chips}>
                  {catalog.golf.map((g) => {
                    const on = trip.golfCourses.includes(g.id);
                    return (
                      <label key={g.id} className={`${s.chip} ${on ? s.chipOn : ""}`}>
                        <input type="checkbox" checked={on} onChange={() => set("golfCourses", toggle(trip.golfCourses, g.id))} />
                        <GolfLink course={g} />
                        {guestsOnly(extras.courses[g.id]) && <span className={s.warnTag}>guests only</span>}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className={s.group}>
                <div className={s.groupTitle}>Jacksonville add-on</div>
                <div className={s.chips}>
                  <label className={`${s.chip} ${trip.jacksonville.enabled ? s.chipOn : ""}`}>
                    <input type="checkbox" checked={trip.jacksonville.enabled}
                      onChange={(e) => set("jacksonville", { enabled: e.target.checked, gameDate: jaguars ? picks.date : trip.jacksonville.gameDate })} />
                    🏈 Include a Jaguars game{trip.jacksonville.enabled ? ` on ${fmt(trip.jacksonville.gameDate, { weekday: "short", month: "short", day: "numeric" })}` : ""}
                  </label>
                  {jaguars
                    ? <button type="button" className={s.chip} onClick={() => setTab("jaguars")}>Build the game weekend →</button>
                    : trip.jacksonville.enabled && (
                      <input type="date" value={trip.jacksonville.gameDate} aria-label="Game date"
                        onChange={(e) => e.target.value && set("jacksonville", { ...trip.jacksonville, gameDate: e.target.value })} />
                    )}
                </div>
              </div>
            </div>
          </details>
        )}

        {tab === "plan" && (
          <>
            <div className={s.legend}>
              <span>Feels like, 7 AM to 10 PM:</span>
              {COMFORT_SCALE.map((c) => <span key={c.label}><i style={{ background: c.color }} />{c.label}</span>)}
              <span>⚡ storm risk 40%+</span>
            </div>
            <section className={s.plan}>
              {plan.map((d) => {
                const isOpen = open === d.date || (open === null && now?.date === d.date);
                return (
                  <DayCard key={d.date} d={d} trip={trip} weather={weather} waits={waits} catalog={catalog} extras={extras} now={now}
                    open={isOpen} onToggle={() => setOpen(isOpen ? "" : d.date)} />
                );
              })}
            </section>
          </>
        )}
      </main>
    </PreviewsContext.Provider>
  );
}
