// Shared artwork for the generated app icons: a rising candle chart.
export function IconArt({ size }: { size: number }) {
  const u = size / 16;
  const bars = [
    { x: 3, y: 9, h: 4, c: "#b2452f" },
    { x: 6.5, y: 7, h: 4, c: "#2f6f4e" },
    { x: 10, y: 4, h: 5, c: "#2f6f4e" },
  ];
  return (
    <div style={{ width: size, height: size, background: "#f6f1e7", border: `${size * 0.03}px solid #e2d8c7`, display: "flex", position: "relative", borderRadius: size * 0.2 }}>
      {bars.map((b, i) => (
        <div key={i} style={{ position: "absolute", left: b.x * u, top: b.y * u, width: 2.5 * u, height: b.h * u, background: b.c, borderRadius: u * 0.4 }} />
      ))}
    </div>
  );
}
