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

export type Venue = { id: string; name: string; lat: number; lon: number; tier?: string; note?: string };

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
