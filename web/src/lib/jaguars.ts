import type { Jaguars } from "./types";

export type Range = [number, number];
export type Vibe = "tailgate" | "barcrawl" | "chill";

/** The user's Jaguars weekend picks. Saved with the trip and carried in share links. */
export type JaxPicks = {
  gameId: string;
  date: string;
  seatId: string;
  nights: number;
  stayId: string;
  arrivalId: string;
  vibe: Vibe;
};

export const DEFAULT_PICKS: JaxPicks = {
  gameId: "wildcard",
  date: "2027-01-17",
  seatId: "corner",
  nights: 1,
  stayId: "sanmarco",
  arrivalId: "rivertaxi",
  vibe: "barcrawl",
};

export const FOOD: Record<Vibe, Range> = { tailgate: [60, 100], barcrawl: [100, 170], chill: [90, 150] };
export const BEDROOM_FACTOR: Record<number, number> = { 1: 0.55, 2: 0.7, 3: 1, 4: 1.3, 5: 1.7, 6: 2.1 };
export const PLAYOFF_PREMIUM = 1.4;

export const add = (...rs: Range[]): Range => rs.reduce<Range>((a, r) => [a[0] + r[0], a[1] + r[1]], [0, 0]);
export const scale = (r: Range, k: number): Range => [r[0] * k, r[1] * k];
export const mid = (r: Range) => (r[0] + r[1]) / 2;
export const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
export const fmtRange = (r: Range) => (Math.round(r[0]) === Math.round(r[1]) ? money(r[0]) : `${money(r[0])}–${money(r[1])}`);

export const bedroomsFor = (people: number) => Math.min(6, Math.max(1, Math.ceil(people / 2)));

export type CostLine = { key: "Tickets" | "Stay" | "Food & drink" | "Getting in" | "Gas"; r: Range };

/** Per-person projected cost of the Jaguars weekend for the given picks. */
export function jaguarsCosts(data: Jaguars, picks: JaxPicks, people: number): { lines: CostLine[]; total: Range } {
  const n = Math.max(1, people);
  const cars = Math.ceil(n / 5);
  const game = data.games.find((g) => g.id === picks.gameId) ?? data.games[0];
  const seat = data.seats.find((x) => x.id === picks.seatId) ?? data.seats[0];
  const stay = data.stays.find((x) => x.id === picks.stayId) ?? data.stays[0];
  const arrival = data.arrival.find((x) => x.id === picks.arrivalId) ?? data.arrival[0];

  const nightly = stay.adr_3br * (BEDROOM_FACTOR[bedroomsFor(n)] ?? 1) * PLAYOFF_PREMIUM;
  const lodging: Range = picks.nights ? [(nightly * 0.85 * picks.nights) / n, (nightly * 1.15 * picks.nights) / n] : [0, 0];
  const getIn: Range = arrival.cost_usd_per_person
    ? arrival.cost_usd_per_person
    : arrival.cost_usd_per_car
      ? scale(arrival.cost_usd_per_car, cars / n)
      : [10, 20];
  const lines: CostLine[] = [
    { key: "Tickets", r: scale(seat.wildcard_usd, game.multiplier) },
    { key: "Stay", r: lodging },
    { key: "Food & drink", r: add(FOOD[picks.vibe], scale(FOOD[picks.vibe], picks.nights * 0.6)) },
    { key: "Getting in", r: getIn },
    { key: "Gas", r: scale(data.drive.gas_usd_round_trip, cars / n) },
  ];
  return { lines, total: add(...lines.map((l) => l.r)) };
}
