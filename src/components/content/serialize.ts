const LS = String.fromCharCode(0x2028);
const PS = String.fromCharCode(0x2029);

/** Safely serialise JSON-LD for embedding in a <script> tag: escapes `<`, `>`, `&` and line separators so content can never close the tag. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .split(LS).join("\\u2028")
    .split(PS).join("\\u2029");
}
