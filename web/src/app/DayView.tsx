"use client";

import { COMFORT, dayHours, typicalFeels } from "@/lib/scheduler";
import type { DayPlan, TripInput, Weather } from "@/lib/types";
import s from "./page.module.css";

const fmtHour = (h: number) => `${((h + 11) % 12) + 1} ${h < 12 ? "AM" : "PM"}`;

/** Hour-by-hour view of one planned day, with a call for each hour. */
export default function DayView({ day, trip, weather, nowHour }: { day: DayPlan; trip: TripInput; weather: Weather; nowHour: number | null }) {
  const lo = COMFORT[trip.cold].coldMin;
  const hi = COMFORT[trip.heat].heatMax;
  return (
    <div className={s.dayview}>
      {day.blocks.filter((b) => b.endHour > b.startHour).map((b, i) => {
        const hrs = dayHours(weather, b.venue, day.date);
        return (
          <div key={i}>
            <h3>{b.label}</h3>
            <table className={s.hours}>
              <thead><tr><th>Hour</th><th>Feels</th><th>Storm</th><th>Call</th></tr></thead>
              <tbody>
                {Array.from({ length: b.endHour - b.startHour }, (_, k) => b.startHour + k).map((h) => {
                  const x = hrs.get(h);
                  const feels = x ? x.feels_f : typicalFeels(h);
                  const storm = x ? x.storm : null;
                  const call =
                    storm !== null && storm >= 40 ? "Indoor ride or show"
                    : feels > hi ? "Shade or A/C break"
                    : feels < lo ? "Layers; indoor queue"
                    : "Outdoor OK";
                  return (
                    <tr key={h} className={h === nowHour ? s.now : storm !== null && storm >= 40 ? s.risk : undefined}>
                      <td>{fmtHour(h)}</td>
                      <td>{Math.round(feels)}°F{x ? "" : "*"}</td>
                      <td>{storm === null ? "–" : `${storm}%`}</td>
                      <td>{call}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      })}
      {day.source === "typical" && <p className={s.sub}>* Typical conditions; live forecast starts about 7 days out.</p>}
    </div>
  );
}
