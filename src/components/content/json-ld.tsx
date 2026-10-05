import { serializeJsonLd } from "./serialize";

/** Renders a JSON-LD script. Data is serialised by serializeJsonLd (escapes `<`). */
export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />;
}
