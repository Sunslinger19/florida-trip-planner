import type { JaxPicks } from "./jaguars";

export type Hour = {
  t: string; // UTC hour, e.g. 2026-12-17T15:00Z
  feels_f: number;
  storm: number; // 0-100
  pop: number;
  wind_dir: number | null;
  wind_mph: number | null;
  sky: number | null;
};

export type Weather = {
  generated: string;
  source: string;
  venues: Record<string, { name: string; hours: Hour[] }>;
};

export type Venue = { id: string; name: string; lat: number; lon: number; tier?: string; note?: string; website?: string; preview?: "reviews"; asos?: string; nws_grid?: string };

export type Catalog = {
  parks: Venue[];
  golf: Venue[];
  resorts: Record<string, string[] | string>;
  addons: { jacksonville: (Venue & { drive_from_wdw_hr: number })[] };
};

export type Tolerance = "low" | "medium" | "high";

export type TripInput = {
  start: string; // YYYY-MM-DD
  end: string;
  travelers: { age: number }[];
  heat: Tolerance;
  cold: Tolerance;
  resort: string;
  parks: string[]; // park ids, in priority order
  golfRounds: number;
  golfCourses: string[]; // course ids, preferred first
  jacksonville: { enabled: boolean; gameDate: string };
  jax?: JaxPicks; // Jaguars weekend picks, saved and shared with the trip
};

export type Block = {
  venue: string;
  label: string;
  startHour: number; // local hour 0-23
  endHour: number;
  feels: [number, number] | null; // min, max during block
  stormPeak: number | null;
  notes: string[];
};

export type DayPlan = { date: string; source: "forecast" | "typical"; blocks: Block[] };

export type Waits = {
  generated: string;
  source: string;
  parks: Record<string, { name: string; wait: number | null; open: boolean }[]>;
};

export type CourseReview = {
  reviews_url: string;
  rating: number;
  reviews: number;
  recommend_pct: number;
  pros: string[];
  cons: string[];
};

export type GolfReviews = { _retrieved: string; courses: Record<string, CourseReview> };

export type Preview = { url: string; domain: string; title: string | null; image: string | null };

/** Course photos baked into the data, so hover cards need no server. */
export type Previews = { courses: Record<string, { image: string | null }> };

export type CourseExtra = {
  other_ratings: { source: string; rating: number; reviews: number | null; url: string }[];
  jan_fee_usd: number | [number, number] | null;
  fee_note: string | null;
  access: string | null;
  takeaways: string[];
  sources: string[];
  retrieved: string;
};

export type GolfExtras = { courses: Record<string, CourseExtra> };

/** True when a course is limited to resort guests or members. */
export const guestsOnly = (x?: CourseExtra) => !!x?.access && /\bonly\b/i.test(x.access) && !/^public/i.test(x.access);

type R = [number, number];
export type Jaguars = {
  status: { record: string; summary: string; as_of: string; source: string };
  stadium: { name: string; capacity_2026: number; capacity_note: string; source: string };
  games: { id: string; name: string; dates: string[]; default_date: string; hosted: string; get_in_usd: number; multiplier: number }[];
  schedule_source: string;
  ticket_source: string;
  seats: { id: string; name: string; blurb: string; wildcard_usd: R }[];
  seat_note: string;
  stays: { id: string; name: string; vibe: string; drive_min: number; adr_3br: number; airbnb_query: string; best_for: string[] }[];
  stay_note: string;
  stay_sources: string[];
  arrival: { id: string; name: string; cost_usd_per_car?: R | null; cost_usd_per_person?: R | null; detail: string }[];
  arrival_source: string;
  pregame: { name: string; where: string; why: string; vibes: string[] }[];
  pregame_source: string;
  drive: { from: string; miles: number; hours: R; route: string; gas_usd_round_trip: R };
  typical_jan_weather: { high_f: number; low_f: number; note: string };
  tips: string[];
};
