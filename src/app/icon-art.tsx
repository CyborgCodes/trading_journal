// Shared artwork for the generated app icons: a rising candle chart.
export function IconArt({ size }: { size: number }) {
  const u = size / 16;
  const bars = [
    { x: 3, y: 9, h: 4, c: "#fb7185" },
    { x: 6.5, y: 7, h: 4, c: "#34d399" },
    { x: 10, y: 4, h: 5, c: "#34d399" },
  ];
  return (
    <div style={{ width: size, height: size, background: "#0b0d10", display: "flex", position: "relative", borderRadius: size * 0.2 }}>
      {bars.map((b, i) => (
        <div key={i} style={{ position: "absolute", left: b.x * u, top: b.y * u, width: 2.5 * u, height: b.h * u, background: b.c, borderRadius: u * 0.4 }} />
      ))}
    </div>
  );
}
