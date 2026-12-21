"use client";

import { useState } from "react";
import type { Preview, Venue } from "@/lib/types";
import s from "./page.module.css";

const previews = new Map<string, Promise<Preview | null>>();
function getPreview(id: string) {
  if (!previews.has(id)) {
    previews.set(id, fetch(`/api/preview?id=${id}`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  }
  return previews.get(id)!;
}

/** Course name linking to its website, with a hover card showing the site's preview image. */
export default function GolfLink({ course }: { course: Venue }) {
  const [hover, setHover] = useState(false);
  const [preview, setPreview] = useState<Preview | null | undefined>(undefined);
  if (!course.website) return <>{course.name}</>;
  const show = () => {
    setHover(true);
    if (preview === undefined) getPreview(course.id).then(setPreview);
  };
  return (
    <span className={s.linkwrap} onMouseEnter={show} onMouseLeave={() => setHover(false)} onFocus={show} onBlur={() => setHover(false)}>
      <a href={course.website} target="_blank" rel="noopener noreferrer" className={s.golflink}>{course.name}</a>
      {hover && (
        <span className={s.card} role="tooltip">
          {preview?.image ? (
            // eslint-disable-next-line @next/next/no-img-element -- remote og:image from the course site
            <img src={preview.image} alt="" className={s.thumb} />
          ) : (
            <span className={s.thumbEmpty}>{preview === undefined ? "Loading preview…" : "No preview image"}</span>
          )}
          <span className={s.cardTitle}>{preview?.title ?? course.name}</span>
          <span className={s.cardDomain}>{preview?.domain ?? new URL(course.website).hostname} ↗</span>
        </span>
      )}
    </span>
  );
}
