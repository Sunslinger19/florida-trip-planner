"use client";

import { useMemo, useState } from "react";
import { dayHours } from "@/lib/scheduler";
import type { Jaguars, TripInput, Weather } from "@/lib/types";
import s from "./jaguars.module.css";

type Range = [number, number];
type Vibe = "tailgate" | "barcrawl" | "chill";

const VIBES: { id: Vibe; name: string; blurb: string }[] = [
  { id: "tailgate", name: "Tailgate hard", blurb: "Grill, cooler, cornhole in the lot from open to kickoff" },
  { id: "barcrawl", name: "Brewery crawl", blurb: "Hop the Sports District breweries, walk in at the gates" },
  { id: "chill", name: "Easy and premium", blurb: "Long brunch, a cocktail, then straight to good seats" },
];
const FOOD: Record<Vibe, Range> = { tailgate: [60, 100], barcrawl: [100, 170], chill: [90, 150] };
const BEDROOM_FACTOR: Record<number, number> = { 1: 0.55, 2: 0.7, 3: 1, 4: 1.3, 5: 1.7, 6: 2.1 };
const PLAYOFF_PREMIUM = 1.4;

const money = (n: number) => `$${Math.round(n).toLocaleString()}`;
const range = (r: Range) => (Math.round(r[0]) === Math.round(r[1]) ? money(r[0]) : `${money(r[0])}–${money(r[1])}`);
const add = (...rs: Range[]): Range => rs.reduce<Range>((a, r) => [a[0] + r[0], a[1] + r[1]], [0, 0]);
const scale = (r: Range, k: number): Range => [r[0] * k, r[1] * k];
const fmtDay = (d: string, opts: Intl.DateTimeFormatOptions = { weekday: "long", month: "short", day: "numeric" }) =>
  new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });
const shift = (d: string, n: number) => {
  const x = new Date(d + "T12:00:00Z");
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

function Choice<T extends string | number>({ value, current, onPick, title, sub, badge }: {
  value: T; current: T; onPick: (v: T) => void; title: string; sub?: string; badge?: string;
}) {
  const on = value === current;
  return (
    <button type="button" className={`${s.choice} ${on ? s.on : ""}`} onClick={() => onPick(value)} aria-pressed={on}>
      {badge && <span className={s.badge}>{badge}</span>}
      <span className={s.choiceTitle}>{title}</span>
      {sub && <span className={s.choiceSub}>{sub}</span>}
    </button>
  );
}

export default function JaguarsTab({ data, trip, weather, onAddToPlan }: {
  data: Jaguars; trip: TripInput; weather: Weather; onAddToPlan: (date: string) => void;
}) {
  const [gameId, setGameId] = useState(data.games[0]?.id ?? "wildcard");
  const game = data.games.find((g) => g.id === gameId) ?? data.games[0];
  const [date, setDate] = useState(game.default_date);
  const [seatId, setSeatId] = useState("corner");
  const [nights, setNights] = useState(1);
  const [stayId, setStayId] = useState("sanmarco");
  const [arrivalId, setArrivalId] = useState("rivertaxi");
  const [vibe, setVibe] = useState<Vibe>("barcrawl");
  const [added, setAdded] = useState(false);

  const people = Math.max(1, trip.travelers.length);
  const cars = Math.ceil(people / 5);
  const bedrooms = Math.min(6, Math.max(1, Math.ceil(people / 2)));
  const seat = data.seats.find((x) => x.id === seatId)!;
  const stay = data.stays.find((x) => x.id === stayId)!;
  const arrival = data.arrival.find((x) => x.id === arrivalId)!;

  const pickGame = (id: string) => {
    setGameId(id);
    setDate(data.games.find((g) => g.id === id)!.default_date);
  };

  // Per-person cost ranges.
  const costs = useMemo(() => {
    const tickets = scale(seat.wildcard_usd, game.multiplier);
    const nightly = stay.adr_3br * (BEDROOM_FACTOR[bedrooms] ?? 1) * PLAYOFF_PREMIUM;
    const lodging: Range = nights ? [(nightly * 0.85 * nights) / people, (nightly * 1.15 * nights) / people] : [0, 0];
    const getIn: Range = arrival.cost_usd_per_person
      ? arrival.cost_usd_per_person
      : arrival.cost_usd_per_car
        ? scale(arrival.cost_usd_per_car, cars / people)
        : [10, 20];
    const gas = scale(data.drive.gas_usd_round_trip, cars / people);
    const food = add(FOOD[vibe], scale(FOOD[vibe], nights * 0.6));
    return [
      { key: "Tickets", r: tickets, cls: s.cTickets },
      { key: "Stay", r: lodging, cls: s.cStay },
      { key: "Food & drink", r: food, cls: s.cFood },
      { key: "Getting in", r: getIn, cls: s.cGetin },
      { key: "Gas", r: gas, cls: s.cGas },
    ];
  }, [seat, game, stay, bedrooms, nights, people, arrival, cars, data.drive, vibe]);
  const total = add(...costs.map((c) => c.r));
  const mid = (r: Range) => (r[0] + r[1]) / 2;
  const totalMid = mid(total);

  // Game-day weather at the stadium, if the forecast reaches that far.
  const hrs = dayHours(weather, "everbank", date);
  const kick = [...hrs.entries()].filter(([h]) => h >= 13 && h <= 16).map(([, x]) => x);
  const wx = kick.length
    ? { feels: Math.round(kick.reduce((a, x) => a + x.feels_f, 0) / kick.length), storm: Math.max(...kick.map((x) => x.storm)), live: true }
    : { feels: Math.round((data.typical_jan_weather.high_f + data.typical_jan_weather.low_f) / 2 + 6), storm: null, live: false };

  const today = new Date().toISOString().slice(0, 10);
  const daysOut = Math.round((new Date(date + "T12:00:00Z").getTime() - new Date(today + "T12:00:00Z").getTime()) / 86400000);

  const checkin = nights ? shift(date, nights >= 2 ? -1 : 0) : null;
  const checkout = nights ? shift(checkin!, nights) : null;
  const airbnb = checkin
    ? `https://www.airbnb.com/s/${stay.airbnb_query}/homes?checkin=${checkin}&checkout=${checkout}&adults=${people}&min_bedrooms=${bedrooms}`
    : null;

  const pregame = data.pregame.filter((p) => p.vibes.includes(vibe)).slice(0, 3);
  const recommendedStay = data.stays.find((x) => x.best_for.includes(vibe))?.id;

  // Game-day timeline around a 1 PM kickoff.
  const steps: { t: string; what: string; detail?: string }[] = [];
  if (nights >= 2) steps.push({ t: fmtDay(shift(date, -1), { weekday: "short" }), what: `Drive up, check in to ${stay.name}`, detail: `${data.drive.route}, about ${data.drive.hours[0]}–${data.drive.hours[1]} h` });
  if (nights === 0) steps.push({ t: "7:30 AM", what: "Leave Orlando", detail: `${data.drive.miles} mi via ${data.drive.route}` });
  if (nights === 1) steps.push({ t: "8:00 AM", what: `Drive up, drop bags at ${stay.name}`, detail: "Most hosts allow early bag drop; ask" });
  if (vibe === "tailgate") steps.push({ t: "9:00 AM", what: "Lots open: claim your spot", detail: "Tailgating is at your space only and ends at kickoff" });
  const stops = vibe === "barcrawl" ? ["9:45 AM", "10:30 AM", "11:00 AM"] : vibe === "tailgate" ? ["11:00 AM"] : ["10:30 AM"];
  pregame.slice(0, stops.length).forEach((p, i) => steps.push({ t: stops[i], what: p.name, detail: p.why }));
  steps.push({ t: "11:30 AM", what: arrival.name, detail: arrival.detail });
  steps.push({ t: "1:00 PM", what: `Kickoff: ${game.name}`, detail: `${seat.name}. Feels like ~${wx.feels}°F${wx.storm !== null ? `, storm risk ${wx.storm}%` : ""}` });
  steps.push({ t: "4:15 PM", what: "Final whistle", detail: arrival.id === "rideshare" ? "Rideshare pickup on Beaver St near Lot Z" : "Let the lots clear; grab a postgame beer nearby" });
  if (nights === 0) steps.push({ t: "6:00 PM", what: "Drive back to Orlando", detail: "Home around 8:30 PM" });
  else steps.push({ t: "Evening", what: "Victory dinner", detail: stay.id === "sanmarco" ? "San Marco Square is 10 minutes away" : stay.id === "beach" ? "Seafood on the beach" : "Riverside and Five Points bars" });
  if (nights >= 1) steps.push({ t: fmtDay(shift(checkin!, nights), { weekday: "short" }), what: "Checkout and drive back", detail: "Beach breakfast on the way out of town" });

  return (
    <section className={s.wrap}>
      <header className={s.hero}>
        <div className={s.heroTop}>
          <span className={s.kicker}>Duval playoff weekend</span>
          <span className={s.status}>{data.status.record} · AFC South champs</span>
        </div>
        <h2 className={s.heroTitle}>{game.name} at {data.stadium.name}</h2>
        <div className={s.heroStats}>
          <div><b>{daysOut > 0 ? daysOut : "Game day"}</b><span>{daysOut > 0 ? "days to go" : ""}</span></div>
          <div><b>{wx.feels}°F</b><span>{wx.live ? "kickoff forecast" : "typical Jan kickoff"}</span></div>
          <div><b>{money(totalMid)}</b><span>per person, est.</span></div>
          <div><b>{data.stadium.capacity_2026.toLocaleString()}</b><span>seats this year</span></div>
        </div>
        <p className={s.heroNote}>{data.status.summary}{game.id !== "wildcard" ? ` Divisional: ${game.hosted.toLowerCase()}.` : ""}</p>
      </header>

      <div className={s.picker}>
        <h3>1. Which game?</h3>
        <div className={s.row}>
          {data.games.map((g) => (
            <Choice key={g.id} value={g.id} current={gameId} onPick={pickGame} title={g.name} sub={`From ${money(g.get_in_usd)} today`} badge={g.id === "wildcard" ? "Confirmed home game" : "If they advance"} />
          ))}
        </div>
        <div className={s.row}>
          {game.dates.map((d) => (
            <Choice key={d} value={d} current={date} onPick={setDate} title={fmtDay(d, { weekday: "short", month: "short", day: "numeric" })} sub={d === game.default_date ? "Most likely" : "Possible"} />
          ))}
        </div>

        <h3>2. Where do you want to sit?</h3>
        <div className={s.row}>
          {data.seats.map((x) => (
            <Choice key={x.id} value={x.id} current={seatId} onPick={setSeatId} title={x.name} sub={`${range(scale(x.wildcard_usd, game.multiplier))} · ${x.blurb}`} />
          ))}
        </div>

        <h3>3. What&apos;s the vibe?</h3>
        <div className={s.row}>
          {VIBES.map((v) => <Choice key={v.id} value={v.id} current={vibe} onPick={setVibe} title={v.name} sub={v.blurb} />)}
        </div>

        <h3>4. How long in Jacksonville?</h3>
        <div className={s.row}>
          <Choice value={0} current={nights} onPick={setNights} title="Day trip" sub="Drive up and back the same day" />
          <Choice value={1} current={nights} onPick={setNights} title="One night" sub="Stay after the game, no drive home tired" />
          <Choice value={2} current={nights} onPick={setNights} title="Two nights" sub="Arrive the day before and make a weekend of it" />
        </div>

        {nights > 0 && (
          <>
            <h3>5. Where do you stay?</h3>
            <div className={s.row}>
              {data.stays.map((x) => (
                <Choice key={x.id} value={x.id} current={stayId} onPick={setStayId} title={x.name} badge={x.id === recommendedStay ? "Best for your vibe" : undefined}
                  sub={`${x.vibe} ~${money(x.adr_3br * (BEDROOM_FACTOR[bedrooms] ?? 1) * PLAYOFF_PREMIUM)}/night for ${bedrooms} BR`} />
              ))}
            </div>
          </>
        )}

        <h3>{nights > 0 ? "6" : "5"}. How do you get to the gates?</h3>
        <div className={s.row}>
          {data.arrival.map((x) => (
            <Choice key={x.id} value={x.id} current={arrivalId} onPick={setArrivalId} title={x.name}
              badge={x.id === "rivertaxi" ? "Bucket list" : undefined}
              sub={x.cost_usd_per_person ? `${range(x.cost_usd_per_person)} per person` : x.cost_usd_per_car ? `${range(x.cost_usd_per_car)} per car` : "Fare not listed"} />
          ))}
        </div>
      </div>

      <div className={s.plan}>
        <div className={s.card}>
          <h3>Projected cost</h3>
          <div className={s.totals}>
            <div><b>{range(total)}</b><span>per person</span></div>
            <div><b>{range(scale(total, people))}</b><span>for {people} {people === 1 ? "person" : "people"}</span></div>
          </div>
          <div className={s.bar} role="img" aria-label="Cost breakdown">
            {costs.filter((c) => mid(c.r) > 0).map((c) => (
              <span key={c.key} className={c.cls} style={{ width: `${(mid(c.r) / totalMid) * 100}%` }} title={`${c.key}: ${range(c.r)}`} />
            ))}
          </div>
          <ul className={s.legend}>
            {costs.filter((c) => mid(c.r) > 0).map((c) => (
              <li key={c.key}><i className={c.cls} />{c.key}<span>{range(c.r)}</span></li>
            ))}
          </ul>
          <p className={s.fine}>Projections, not quotes. Tickets start from today&apos;s {money(game.get_in_usd)} get-in ({data.seat_note}) Stay: {data.stay_note}</p>
        </div>

        <div className={s.card}>
          <h3>Your game day</h3>
          <ol className={s.timeline}>
            {steps.map((x, i) => (
              <li key={i}>
                <span className={s.time}>{x.t}</span>
                <span className={s.dot} />
                <span><b>{x.what}</b>{x.detail && <small>{x.detail}</small>}</span>
              </li>
            ))}
          </ol>
          <p className={s.fine}>Kickoff times are set by the NFL about a week out; the plan assumes 1 PM.</p>
        </div>

        <div className={s.card}>
          <h3>Pregame picks for a {VIBES.find((v) => v.id === vibe)!.name.toLowerCase()} day</h3>
          <div className={s.spots}>
            {pregame.map((p) => (
              <div key={p.name} className={s.spot}>
                <b>{p.name}</b>
                <small>{p.where}</small>
                <span>{p.why}</span>
              </div>
            ))}
          </div>
        </div>

        {nights > 0 && (
          <div className={`${s.card} ${s.stayCard}`}>
            <div>
              <h3>Stay: {stay.name}</h3>
              <p>{stay.vibe} {stay.drive_min} min to the stadium.</p>
              <p className={s.fine}>{fmtDay(checkin!, { weekday: "short", month: "short", day: "numeric" })} to {fmtDay(checkout!, { weekday: "short", month: "short", day: "numeric" })} · {people} guests · {bedrooms}+ bedrooms</p>
            </div>
            <a className={s.cta} href={airbnb!} target="_blank" rel="noopener noreferrer">Search Airbnb ↗</a>
          </div>
        )}

        <div className={`${s.card} ${s.tips}`}>
          <h3>Insider tips</h3>
          <ul>{data.tips.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>

        <button className={s.cta} type="button" onClick={() => { onAddToPlan(date); setAdded(true); }}>
          {added ? "Added to your trip plan" : `Add ${fmtDay(date, { month: "short", day: "numeric" })} to my trip plan`}
        </button>

        <p className={s.fine}>
          Sources: <a href={data.status.source} target="_blank" rel="noopener noreferrer">standings</a> · <a href={data.stadium.source} target="_blank" rel="noopener noreferrer">stadium</a> · <a href={data.schedule_source} target="_blank" rel="noopener noreferrer">schedule</a> · <a href={data.ticket_source} target="_blank" rel="noopener noreferrer">tickets</a> · <a href={data.arrival_source} target="_blank" rel="noopener noreferrer">parking</a> · <a href={data.pregame_source} target="_blank" rel="noopener noreferrer">pregame</a>. Researched {data.status.as_of}.
        </p>
      </div>
    </section>
  );
}
