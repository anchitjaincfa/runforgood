"use client";
/** Polite screen-reader announcements. Render once per page region; change `message` to announce. */
export function LiveRegion({ message }: { message: string }) {
  return <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">{message}</div>;
}
