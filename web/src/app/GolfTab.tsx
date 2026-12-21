"use client";

import { useContext, useState } from "react";
import GolfLink, { PreviewsContext } from "./GolfLink";
import { dayHours } from "@/lib/scheduler";
import { guestsOnly } from "@/lib/types";
import type { Catalog, GolfExtras, GolfReviews, TripInput, Weather } from "@/lib/types";
import s from "./page.module.css";

const fmtDate = (d: string) =>
  new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

/** Pick a course and see its review summary, pros and cons, and morning weather for the trip. */
const fee = (f: number | [number, number] | null) => (f === null ? null : Array.isArray(f) ? `$${f[0]}–${f[1]}` : `$${f}`);

const feeMid = (f: number | [number, number] | null | undefined) => (f == null ? Infinity : Array.isArray(f) ? (f[0] + f[1]) / 2 : f);
type Sort = "rating" | "fee" | "name";

export default function GolfTab({ catalog, reviews, extras, trip, weather, onToggleCourse, readOnly }: {
  catalog: Catalog; reviews: GolfReviews; extras: GolfExtras; trip: TripInput; weather: Weather; onToggleCourse: (id: string) => void; readOnly?: boolean;
}) {
  const [id, setId] = useState(trip.golfCourses[0] ?? catalog.golf[0]?.id ?? "");
  const [sort, setSort] = useState<Sort>("rating");
  const { baked } = useContext(PreviewsContext);
  const photo = baked.courses[id]?.image;
  const inTrip = trip.golfCourses.includes(id);
  const rows = [...catalog.golf].sort((a, b) =>
    sort === "name" ? a.name.localeCompare(b.name)
    : sort === "fee" ? feeMid(extras.courses[a.id]?.jan_fee_usd) - feeMid(extras.courses[b.id]?.jan_fee_usd)
    : (reviews.courses[b.id]?.rating ?? 0) - (reviews.courses[a.id]?.rating ?? 0));
  const head = (key: Sort, label: string) => (
    <th aria-sort={sort === key ? (key === "rating" ? "descending" : "ascending") : undefined}>
      <button type="button" className={sort === key ? s.sorted : undefined} onClick={() => setSort(key)}>{label}{sort === key ? (key === "rating" ? " ↓" : " ↑") : ""}</button>
    </th>
  );
  const course = catalog.golf.find((g) => g.id === id);
  const r = reviews.courses[id];
  const x = extras.courses[id];
  const days: string[] = [];
  for (let d = new Date(trip.start + "T12:00:00Z"); d <= new Date(trip.end + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1)) days.push(d.toISOString().slice(0, 10));

  return (
    <section className={s.golftab}>
      <div className={s.tableWrap}>
        <table className={s.compare}>
          <thead>
            <tr>{head("name", "Course")}{head("rating", "GolfPass rating")}<th>Reviews</th>{head("fee", "January fee")}<th>Access</th></tr>
          </thead>
          <tbody>
            {rows.map((g) => {
              const gr = reviews.courses[g.id];
              const gx = extras.courses[g.id];
              return (
                <tr key={g.id} className={g.id === id ? s.sel : undefined} onClick={() => setId(g.id)}>
                  <td><b>{g.name}</b>{trip.golfCourses.includes(g.id) && <span className={s.tag} style={{ marginLeft: 6 }}>in your trip</span>}</td>
                  <td>{gr ? <>{gr.rating.toFixed(1)}<span className={s.bar5}><i style={{ width: `${(gr.rating / 5) * 100}%` }} /></span></> : "–"}</td>
                  <td>{gr ? gr.reviews.toLocaleString() : "–"}</td>
                  <td>{fee(gx?.jan_fee_usd ?? null) ?? "Not published"}</td>
                  <td>{guestsOnly(gx) ? <span className={s.warn}>Guests or members only</span> : gx?.access ? "Open to the public" : g.tier}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className={s.attrib}>Tap a row for the full breakdown. Tap a column heading to sort.</p>

      {course && (
        <article className={s.day}>
          {photo && (
            // eslint-disable-next-line @next/next/no-img-element -- remote course photo
            <img key={photo} src={photo} alt="" className={s.photo} onError={(e) => { e.currentTarget.style.display = "none"; }} />
          )}
          <div className={s.courseHead}>
            <h2><GolfLink course={course} /> <span className={s.tag}>{course.tier}</span></h2>
            {!readOnly && (
              <button type="button" className={`${s.cta} ${inTrip ? s.ctaOff : ""}`} onClick={() => onToggleCourse(id)}>
                {inTrip ? "Remove from my trip" : "Add to my trip"}
              </button>
            )}
          </div>
          {course.note && <p className={s.meta}>{course.note}</p>}
          {x && (
            <dl className={s.facts}>
              {x.access && (<><dt>Access</dt><dd className={guestsOnly(x) ? s.warn : undefined}>{x.access}</dd></>)}
              <dt>January fee</dt>
              <dd>{fee(x.jan_fee_usd) ?? "Not published"}{x.fee_note ? ` · ${x.fee_note}` : ""}</dd>
            </dl>
          )}
          {r ? (
            <>
              <p className={s.score}>
                <strong>{r.rating.toFixed(1)}</strong> / 5 from {r.reviews.toLocaleString()} reviews · {r.recommend_pct}% recommend
              </p>
              {x?.other_ratings.length ? (
                <p className={s.meta}>
                  Also:{" "}
                  {x.other_ratings.map((o, i) => (
                    <span key={o.source}>
                      {i > 0 && " · "}
                      <a href={o.url} target="_blank" rel="noopener noreferrer">{o.source} {o.rating.toFixed(1)}{o.reviews ? ` (${o.reviews})` : ""} ↗</a>
                    </span>
                  ))}
                </p>
              ) : null}
              <div className={s.proscons}>
                <div>
                  <h3>Golfers like</h3>
                  <ul>{r.pros.map((p) => <li key={p}>{p}</li>)}</ul>
                </div>
                <div>
                  <h3>Watch out for</h3>
                  <ul>{r.cons.map((c) => <li key={c}>{c}</li>)}</ul>
                </div>
              </div>
              {x?.takeaways.length ? (
                <div>
                  <h3>What recent reviewers said</h3>
                  <ul className={s.takeaways}>{x.takeaways.map((t) => <li key={t}>{t}</li>)}</ul>
                </div>
              ) : null}
              <p className={s.meta}>
                <a href={r.reviews_url} target="_blank" rel="noopener noreferrer">Read the full reviews on GolfPass ↗</a>
                {course.website && <> · <a href={course.website} target="_blank" rel="noopener noreferrer">Course website ↗</a></>}
              </p>
              <p className={s.attrib}>Summaries and takeaways are our paraphrase of public reviews (GolfPass, Tripadvisor, Yelp), read {x?.retrieved ?? reviews._retrieved}. Fees change; confirm when booking.</p>
            </>
          ) : (
            <p className={s.meta}>No review summary yet.</p>
          )}

          <h3>Morning conditions on your trip (7 AM–12 PM)</h3>
          <table className={s.hours}>
            <thead><tr><th>Day</th><th>Feels</th><th>Storm</th></tr></thead>
            <tbody>
              {days.map((d) => {
                const hrs = [...dayHours(weather, id, d).entries()].filter(([h]) => h >= 7 && h < 12).map(([, x]) => x);
                if (!hrs.length) return <tr key={d}><td>{fmtDate(d)}</td><td colSpan={2}>Outside forecast range</td></tr>;
                const f = hrs.map((x) => x.feels_f);
                return (
                  <tr key={d} className={Math.max(...hrs.map((x) => x.storm)) >= 40 ? s.risk : undefined}>
                    <td>{fmtDate(d)}</td>
                    <td>{Math.round(Math.min(...f))}–{Math.round(Math.max(...f))}°F</td>
                    <td>{Math.max(...hrs.map((x) => x.storm))}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </article>
      )}
    </section>
  );
}
