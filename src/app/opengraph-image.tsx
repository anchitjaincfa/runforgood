import { ImageResponse } from "next/og";

export const alt = "Run for Good: a board of charity marathon spots (demo)";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#14532d", color: "#ffffff", padding: 72 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ width: 64, height: 64, borderRadius: 32, background: "#d9441f", display: "flex" }} />
          <div style={{ fontSize: 40, fontWeight: 700, display: "flex" }}>Run for Good</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.05, display: "flex" }}>Charity marathon spots, honestly labelled</div>
          <div style={{ fontSize: 32, color: "#dcfce7", display: "flex" }}>Independent directory. Demo build with illustrative data.</div>
        </div>
        <div style={{ height: 12, background: "#fbfaf7", borderRadius: 6, display: "flex" }} />
      </div>
    ),
    size,
  );
}
