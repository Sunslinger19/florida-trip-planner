/** Colour scale for hourly "feels like" temperature (°F). */
export const COMFORT_SCALE: { max: number; color: string; label: string }[] = [
  { max: 45, color: "#1e3a8a", label: "Cold" },
  { max: 55, color: "#2563eb", label: "Chilly" },
  { max: 65, color: "#0891b2", label: "Cool" },
  { max: 78, color: "#16a34a", label: "Ideal" },
  { max: 86, color: "#ca8a04", label: "Warm" },
  { max: 94, color: "#ea580c", label: "Hot" },
  { max: Infinity, color: "#dc2626", label: "Very hot" },
];

export const comfort = (feels: number) => COMFORT_SCALE.find((c) => feels < c.max) ?? COMFORT_SCALE[COMFORT_SCALE.length - 1];
