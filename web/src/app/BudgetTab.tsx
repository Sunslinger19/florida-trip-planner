"use client";

import { PARK_SOURCE, type BudgetLine } from "@/lib/budget";
import { fmtRange, mid, scale, type Range } from "@/lib/jaguars";
import s from "./page.module.css";

const COLORS = ["#2563eb", "#16a34a", "#0e7490", "#d97706", "#db2777", "#7c3aed", "#65a30d", "#dc2626", "#0891b2"];

/** Projected trip cost per person, built from the same picks as the plan. */
export default function BudgetTab({ budget, people, jaxOn, resort }: {
  budget: { lines: BudgetLine[]; total: Range; unknown: number }; people: number; jaxOn: boolean; resort: string;
}) {
  const priced = budget.lines.filter((l) => l.r);
  const totalMid = mid(budget.total) || 1;
  const color = (l: BudgetLine) => COLORS[budget.lines.indexOf(l) % COLORS.length];
  return (
    <section className={s.budget}>
      <article className={s.day}>
        <h2>Projected trip budget</h2>
        <div className={s.totals}>
          <div><b>{fmtRange(budget.total)}</b><span>per person</span></div>
          <div><b>{fmtRange(scale(budget.total, people))}</b><span>for {people} {people === 1 ? "person" : "people"}</span></div>
        </div>
        <div className={s.bar} role="img" aria-label="Budget breakdown">
          {priced.map((l) => <span key={l.key} style={{ width: `${(mid(l.r!) / totalMid) * 100}%`, background: color(l) }} title={`${l.label}: ${fmtRange(l.r!)}`} />)}
        </div>
        <ul className={s.lines}>
          {budget.lines.map((l) => (
            <li key={l.key}>
              <i style={{ background: l.r ? color(l) : "transparent", border: l.r ? undefined : "1px dashed currentColor" }} />
              <span>{l.label}<small>{l.detail}</small></span>
              <b>{l.r ? fmtRange(l.r) : "Not published"}</b>
            </li>
          ))}
        </ul>
        {budget.unknown > 0 && <p className={s.note}>{budget.unknown} golf {budget.unknown === 1 ? "round has" : "rounds have"} no published January fee, so the total leaves {budget.unknown === 1 ? "it" : "them"} out.</p>}
        <p className={s.attrib}>
          Projections, not quotes. It updates as you change parks, golf{jaxOn ? " and Jaguars picks" : ""}. Park tickets use 2027 one-day prices (<a href={PARK_SOURCE} target="_blank" rel="noopener noreferrer">source</a>); multi-day tickets cost less per day.
          {!jaxOn && " Turn on the Jaguars game to add that weekend."}
        </p>
      </article>
      <article className={s.day}>
        <h2>Not in this number</h2>
        <ul className={s.excluded}>
          <li>Your room{resort ? ` at ${resort}` : ""}: resort rates are not in the data yet</li>
          <li>Flights and rental car</li>
          <li>Lightning Lane passes, club rental and souvenirs</li>
        </ul>
      </article>
    </section>
  );
}
