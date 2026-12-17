import type { TripInput } from "./types";

// Trip inputs travel in the link itself (base64url JSON), so sharing needs no account or server storage.
export function encodeTrip(t: TripInput): string {
  const bytes = new TextEncoder().encode(JSON.stringify(t));
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeTrip(s: string): TripInput | null {
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    const json = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    const t = JSON.parse(json);
    return t && typeof t.start === "string" && typeof t.end === "string" ? (t as TripInput) : null;
  } catch {
    return null;
  }
}
