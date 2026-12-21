"use client";

import { createContext, useContext, useState } from "react";
import type { Preview, Previews, Venue } from "@/lib/types";
import s from "./page.module.css";

/** Baked course photos, plus whether the /api/preview route exists (it does not in the one-file build). */
export const PreviewsContext = createContext<{ baked: Previews; api: boolean }>({ baked: { courses: {} }, api: true });

const fetched = new Map<string, Promise<Preview | null>>();
function getPreview(id: string) {
  if (!fetched.has(id)) {
    fetched.set(id, fetch(`/api/preview?id=${id}`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  }
  return fetched.get(id)!;
}

/** Course name linking to its website, with a hover card showing a course photo. */
export default function GolfLink({ course }: { course: Venue }) {
  const { baked, api } = useContext(PreviewsContext);
  const [hover, setHover] = useState(false);
  const [live, setLive] = useState<Preview | null | undefined>(undefined);
  if (!course.website) return <>{course.name}</>;
  const bakedImage = baked.courses[course.id]?.image ?? null;
  const image = bakedImage ?? live?.image ?? null;
  const loading = !bakedImage && api && live === undefined;
  const show = () => {
    setHover(true);
    if (!bakedImage && api && live === undefined) getPreview(course.id).then(setLive);
  };
  return (
    <span className={s.linkwrap} onMouseEnter={show} onMouseLeave={() => setHover(false)} onFocus={show} onBlur={() => setHover(false)}>
      <a href={course.website} target="_blank" rel="noopener noreferrer" className={s.golflink}>{course.name}</a>
      {hover && (
        <span className={s.card} role="tooltip">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element -- remote course photo
            <img src={image} alt="" className={s.thumb} />
          ) : (
            <span className={s.thumbEmpty}>{loading ? "Loading preview…" : "No preview image"}</span>
          )}
          <span className={s.cardTitle}>{course.name}</span>
          <span className={s.cardDomain}>{new URL(course.website).hostname.replace(/^www\./, "")} ↗</span>
        </span>
      )}
    </span>
  );
}
