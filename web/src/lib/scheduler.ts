import type { Catalog, DayPlan, Hour, Tolerance, TripInput, Weather } from "./types";

const TZ = "America/New_York";
// Typical mid-January Orlando (approximate climate normals); used past the forecast horizon.
const TYPICAL_JAN = { lowF: 50, highF: 72, storm: 10 };

const COMFORT: Record<Tolerance, { coldMin: number; heatMax: number }> = {
  low: { coldMin: 60, heatMax: 82 },
  medium: { coldMin: 55, heatMax: 88 },
  high: { coldMin: 45, heatMax: 95 },
};

function localParts(utc: string): { date: string; hour: number } {
  const d = new Date(utc.replace("Z", ":00Z"));
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}

/** Hours for one venue on one local date, indexed by local hour. */
function dayHours(w: Weather, venue: string, date: string): Map<number, Hour> {
  const m = new Map<number, Hour>();
  for (const h of w.venues[venue]?.hours ?? []) {
    const lp = localParts(h.t);
    if (lp.date === date) m.set(lp.hour, h);
  }
  return m;
}

function typicalFeels(hour: number): number {
  // Simple diurnal curve: low near 7 AM, high near 3 PM.
  const x = Math.cos(((hour - 15) / 24) * 2 * Math.PI);
  return Math.round(TYPICAL_JAN.lowF + ((x + 1) / 2) * (TYPICAL_JAN.highF - TYPICAL_JAN.lowF));
}

function discomfort(feels: number, heat: Tolerance, cold: Tolerance): number {
  const lo = COMFORT[cold].coldMin;
  const hi = COMFORT[heat].heatMax;
  return feels < lo ? lo - feels : feels > hi ? feels - hi : 0;
}

/** Score a block: lower is better. Storm risk weighs more outdoors. */
function scoreBlock(hours: Map<number, Hour>, from: number, to: number, input: TripInput, outdoor: number) {
  let score = 0;
  const feels: number[] = [];
  let stormPeak = 0;
  for (let h = from; h < to; h++) {
    const x = hours.get(h);
    const f = x ? x.feels_f : typicalFeels(h);
    const s = x ? x.storm : TYPICAL_JAN.storm;
    feels.push(f);
    stormPeak = Math.max(stormPeak, s);
    score += discomfort(f, input.heat, input.cold) + outdoor * (s / 10);
  }
  return { score, feels: [Math.min(...feels), Math.max(...feels)] as [number, number], stormPeak };
}

function dates(start: string, end: string): string[] {
  const out: string[] = [];
  for (let d = new Date(start + "T12:00:00Z"); d <= new Date(end + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

function stormNotes(hours: Map<number, Hour>, from: number, to: number): string[] {
  const risky = [];
  for (let h = from; h < to; h++) if ((hours.get(h)?.storm ?? 0) >= 40) risky.push(h);
  if (!risky.length) return [];
  const fmt = (h: number) => `${((h + 11) % 12) + 1} ${h < 12 ? "AM" : "PM"}`;
  return [`Storm risk ${fmt(risky[0])}–${fmt(risky[risky.length - 1] + 1)}: plan indoor rides or a break`];
}

export function buildPlan(input: TripInput, w: Weather, cat: Catalog): DayPlan[] {
  const days = dates(input.start, input.end);
  const anyVenue = Object.keys(w.venues)[0];
  const plans: DayPlan[] = days.map((date) => ({
    date,
    source: anyVenue && dayHours(w, anyVenue, date).size >= 12 ? "forecast" : "typical",
    blocks: [],
  }));
  const free = new Set(days);
  const name = (id: string) => [...cat.parks, ...cat.golf].find((v) => v.id === id)?.name ?? id;

  // 1. Jacksonville add-on: game day is a fixed anchor.
  if (input.jacksonville.enabled && free.has(input.jacksonville.gameDate)) {
    const jax = cat.addons.jacksonville[0];
    const hrs = dayHours(w, jax.id, input.jacksonville.gameDate);
    const s = scoreBlock(hrs, 12, 18, input, 1);
    plans.find((p) => p.date === input.jacksonville.gameDate)!.blocks.push({
      venue: jax.id,
      label: `${jax.name} (game day; about ${jax.drive_from_wdw_hr} h drive each way)`,
      startHour: 9,
      endHour: 21,
      feels: s.feels,
      stormPeak: s.stormPeak,
      notes: [
        ...(s.feels[0] < 50 ? ["Bring layers: feels-like drops below 50°F in the stands"] : []),
        "Confirm kickoff time once the NFL sets it",
      ],
    });
    free.delete(input.jacksonville.gameDate);
  }

  // 2. Golf: best morning window (7 AM–12 PM) across free days, lowest score first.
  const courses = input.golfCourses.length ? input.golfCourses : cat.golf.slice(0, 1).map((g) => g.id);
  for (let r = 0; r < input.golfRounds; r++) {
    const course = courses[r % courses.length];
    let best: { date: string; start: number; s: ReturnType<typeof scoreBlock> } | null = null;
    for (const date of free) {
      const hrs = dayHours(w, course, date);
      for (const start of [7, 8, 9]) {
        const s = scoreBlock(hrs, start, start + 5, input, 2);
        if (!best || s.score < best.s.score) best = { date, start, s };
      }
    }
    if (!best) break;
    const hrs = dayHours(w, course, best.date);
    plans.find((p) => p.date === best!.date)!.blocks.push({
      venue: course,
      label: `Golf: ${name(course)}`,
      startHour: best.start,
      endHour: best.start + 5,
      feels: best.s.feels,
      stormPeak: best.s.stormPeak,
      notes: stormNotes(hrs, best.start, best.start + 5),
    });
    free.delete(best.date);
  }

  // 3. Parks: each wanted park gets the free day with the lowest 9 AM–9 PM score.
  for (const park of input.parks) {
    let best: { date: string; s: ReturnType<typeof scoreBlock> } | null = null;
    for (const date of free) {
      const s = scoreBlock(dayHours(w, park, date), 9, 21, input, 1);
      if (!best || s.score < best.s.score) best = { date, s };
    }
    if (!best) break;
    plans.find((p) => p.date === best!.date)!.blocks.push({
      venue: park,
      label: name(park),
      startHour: 9,
      endHour: 21,
      feels: best.s.feels,
      stormPeak: best.s.stormPeak,
      notes: stormNotes(dayHours(w, park, best.date), 9, 21),
    });
    free.delete(best.date);
  }

  // 4. Leftover days.
  for (const date of free) {
    plans.find((p) => p.date === date)!.blocks.push({
      venue: "ds",
      label: "Open day: Disney Springs, spa, or pool",
      startHour: 11,
      endHour: 21,
      feels: null,
      stormPeak: null,
      notes: [],
    });
  }
  for (const p of plans) p.blocks.sort((a, b) => a.startHour - b.startHour);
  return plans;
}
