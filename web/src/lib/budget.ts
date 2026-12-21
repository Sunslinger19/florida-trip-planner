import { add, jaguarsCosts, scale, type JaxPicks, type Range } from "./jaguars";
import type { Catalog, GolfExtras, Jaguars, TripInput } from "./types";

// 2027 one-day, one-park ticket: most days $159-169, Magic Kingdom peaks at $184.
// Source: https://www.disneyfoodblog.com/2026/04/16/full-list-of-disney-world-ticket-prices-for-2027/
export const PARK_DAY_USD: Range = [159, 184];
export const PARK_SOURCE = "https://www.disneyfoodblog.com/2026/04/16/full-list-of-disney-world-ticket-prices-for-2027/";

// Our planning assumption for meals and drinks on an Orlando day, not a quoted price.
export const FOOD_DAY_USD: Range = [70, 120];

export type BudgetLine = { key: string; label: string; detail: string; r: Range | null };

/** Per-person trip budget from the current picks. Lines with r = null have no published price. */
export function tripBudget(trip: TripInput, catalog: Catalog, extras: GolfExtras, jaguars: Jaguars | null, picks: JaxPicks): { lines: BudgetLine[]; total: Range; unknown: number } {
  const lines: BudgetLine[] = [];
  const people = Math.max(1, trip.travelers.length);

  if (trip.parks.length) {
    const names = trip.parks.map((id) => catalog.parks.find((p) => p.id === id)?.name ?? id);
    const ticketed = trip.parks.filter((id) => id !== "ds").length;
    if (ticketed) lines.push({ key: "parks", label: `Park tickets (${ticketed} ${ticketed === 1 ? "day" : "days"})`, detail: names.join(", "), r: scale(PARK_DAY_USD, ticketed) });
  }

  const courses = trip.golfCourses.length ? trip.golfCourses : catalog.golf.slice(0, 1).map((g) => g.id);
  for (let i = 0; i < trip.golfRounds; i++) {
    const id = courses[i % courses.length];
    const fee = extras.courses[id]?.jan_fee_usd ?? null;
    const name = catalog.golf.find((g) => g.id === id)?.name ?? id;
    lines.push({
      key: `golf${i}`,
      label: `Golf round ${i + 1}`,
      detail: fee === null ? `${name}: fee not published (dynamic pricing)` : name,
      r: fee === null ? null : Array.isArray(fee) ? fee : [fee, fee],
    });
  }

  if (jaguars && trip.jacksonville.enabled) {
    const c = jaguarsCosts(jaguars, picks, people);
    const game = jaguars.games.find((g) => g.id === picks.gameId) ?? jaguars.games[0];
    const seat = jaguars.seats.find((x) => x.id === picks.seatId) ?? jaguars.seats[0];
    lines.push({ key: "jax", label: "Jaguars weekend", detail: `${game.name}, ${seat.name.toLowerCase()}, ${picks.nights ? `${picks.nights} night${picks.nights > 1 ? "s" : ""}` : "day trip"}`, r: c.total });
  }

  const dayCount = Math.max(1, Math.round((Date.parse(trip.end) - Date.parse(trip.start)) / 86400000) + 1);
  const jaxDays = jaguars && trip.jacksonville.enabled ? Math.max(1, picks.nights) : 0;
  const foodDays = Math.max(0, dayCount - jaxDays);
  if (foodDays) lines.push({ key: "food", label: `Food and drinks in Orlando (${foodDays} ${foodDays === 1 ? "day" : "days"})`, detail: `Our assumption: $${FOOD_DAY_USD[0]} to $${FOOD_DAY_USD[1]} a day`, r: scale(FOOD_DAY_USD, foodDays) });

  const known = lines.filter((l) => l.r).map((l) => l.r!) as Range[];
  return { lines, total: known.length ? add(...known) : [0, 0], unknown: lines.length - known.length };
}
