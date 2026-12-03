// Segmented ring gauge. segs: [{ v, c }]; a transparent segment leaves a gap (progress ring).
const Ring = ({ segs, size, stroke, children }) => {
  const r = (size - stroke) / 2;
  const C = 2 * Math.PI * r;
  const total = segs.reduce((a, s) => a + s.v, 0) || 1;
  const gap = segs.filter((s) => s.v).length > 1 ? stroke + 4 : 0;
  const starts = segs.map((_, i) => segs.slice(0, i).reduce((a, s) => a + (s.v / total) * C, 0));
  return (
    <div className="gauge" style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--s2)" strokeWidth={stroke} />
        {segs.map((s, i) => {
          const len = (s.v / total) * C;
          const start = starts[i];
          if (!s.v) return null;
          return (
            <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.c} strokeWidth={stroke}
              strokeLinecap="round" strokeDasharray={`${Math.max(0, len - gap)} ${C}`} strokeDashoffset={-start - gap / 2} />
          );
        })}
      </svg>
      <div className="rc">{children}</div>
    </div>
  );
};

export default Ring;
