import { useEffect, useRef, useState } from 'react';
import { STATUSES } from '../constants';
import Ring from './Ring';

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const toDate = (s) => new Date(s.replace(' ', 'T') + 'Z');
const daysBetween = (a, b) => Math.max(0, Math.round((toDate(b) - toDate(a)) / 864e5));

const lastTwelveMonths = () => {
  const now = new Date();
  return Array.from({ length: 12 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 11 + i, 1));
};

// Added vs beaten per month. Drag or tap to read a month.
const LineChart = ({ months, series }) => {
  const box = useRef(null);
  const [W, setW] = useState(320);
  const [idx, setIdx] = useState(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width || 320));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const H = 190, pl = 26, pr = 58, pt = 10, pb = 26, n = months.length;
  const top = Math.max(2, Math.ceil(Math.max(...series.flatMap((s) => s.v)) / 2) * 2);
  const step = (W - pl - pr) / (n - 1);
  const x = (i) => pl + i * step;
  const y = (v) => pt + (H - pt - pb) * (1 - v / top);
  const ends = series.map((s) => y(s.v[n - 1]));
  if (Math.abs(ends[0] - ends[1]) < 14) { const mid = (ends[0] + ends[1]) / 2; const up = ends[0] <= ends[1] ? 0 : 1; ends[up] = mid - 7; ends[1 - up] = mid + 7; }

  const pick = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setIdx(Math.max(0, Math.min(n - 1, Math.round((e.clientX - r.left - pl) / step))));
  };
  const tipW = 150;

  return (
    <div className="chartbox" ref={box}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Games added and beaten per month"
        onPointerDown={pick} onPointerMove={pick} onPointerLeave={(e) => e.pointerType === 'mouse' && setIdx(null)}>
        {[0, top / 2, top].map((t) => (
          <g key={t}><line className="gl" x1={pl} x2={W - pr} y1={y(t)} y2={y(t)} /><text className="ax" x={pl - 8} y={y(t) + 4} textAnchor="end">{t}</text></g>
        ))}
        {months.map((m, i) => i % 2 === 0 && (
          <text key={i} className="ax" x={x(i)} y={H - 6} textAnchor="middle">{m.toLocaleString('en', { month: 'short' })}</text>
        ))}
        {series.map((s, k) => (
          <g key={s.name}>
            <path d={s.v.map((v, i) => `${i ? 'L' : 'M'}${x(i)} ${y(v)}`).join('')} fill="none" stroke={s.c} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            <text className="dl" x={x(n - 1) + 10} y={ends[k] + 4}>{s.name}</text>
          </g>
        ))}
        {idx !== null && (
          <g>
            <line className="xl" x1={x(idx)} x2={x(idx)} y1={pt} y2={H - pb} />
            {series.map((s) => <circle key={s.name} cx={x(idx)} cy={y(s.v[idx])} r="4.5" fill={s.c} stroke="var(--s1)" strokeWidth="2" />)}
          </g>
        )}
      </svg>
      {idx !== null && (
        <div className="tip" style={{ left: Math.max(0, Math.min(W - tipW, x(idx) - tipW / 2)), top: -64, width: tipW }}>
          <b>{months[idx].toLocaleString('en', { month: 'long', year: 'numeric' })}</b>
          {series.map((s) => <span key={s.name}><i style={{ background: s.c }} />{s.name} {s.v[idx]}</span>)}
        </div>
      )}
    </div>
  );
};

const Bars = ({ rows, color }) => {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <div className="bars">
      {rows.map(([label, n], i) => (
        <span key={i} style={{ display: 'contents' }}>
          <span className="lab">{label}</span>
          <span className="tr"><i style={{ width: `${(n / max) * 100}%`, background: color }} /></span>
          <span className="val">{n}</span>
        </span>
      ))}
    </div>
  );
};

const StatsView = ({ games }) => {
  const months = lastTwelveMonths();
  const keys = months.map(monthKey);
  const toplay = games.filter((g) => g.status === 'to-play');
  const hrs = Math.round(toplay.reduce((a, g) => a + (g.hours || 0), 0));
  const unknown = toplay.filter((g) => !g.hours).length;
  const counts = STATUSES.map((s) => ({ ...s, n: games.filter((g) => g.status === s.id).length }));

  const perMonth = (field) => keys.map((k) => games.filter((g) => g[field]?.slice(0, 7) === k).length);
  const series = [
    { name: 'Added', c: 'var(--toplay)', v: perMonth('added_at') },
    { name: 'Beaten', c: 'var(--beaten)', v: perMonth('beaten_at') },
  ];
  const added = series[0].v.reduce((a, b) => a + b, 0);
  const beat = series[1].v.reduce((a, b) => a + b, 0);
  const diff = added - beat;

  const spans = games.filter((g) => g.beaten_at && g.added_at).map((g) => ({ g, d: daysBetween(g.added_at, g.beaten_at) }));
  const avg = spans.length ? Math.round(spans.reduce((a, s) => a + s.d, 0) / spans.length) : null;
  const fastest = spans.slice().sort((a, b) => a.d - b.d)[0];

  const genres = {};
  games.forEach((g) => { const k = (g.genre || 'Unknown').split(',')[0].trim(); genres[k] = (genres[k] || 0) + 1; });
  const genreRows = Object.entries(genres).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const ratingRows = [5, 4, 3, 2, 1].map((r) => [<span key={r} className="star">{'★'.repeat(r)}</span>, games.filter((g) => g.rating === r).length]);

  return (
    <>
      <header className="top"><div className="toprow"><h1 className="h1">Stats</h1></div></header>
      <section className="hero">
        <div className="herocard">
          <Ring segs={counts.map((s) => ({ v: s.n, c: s.color }))} size={232} stroke={18}>
            <b style={{ fontSize: 54 }}>{hrs}<small style={{ fontSize: 24, color: 'var(--ink2)' }}> h</small></b>
            <span>left to play</span>
          </Ring>
          <div className="legend" style={{ justifyContent: 'center', marginTop: 18 }}>
            {counts.map((s) => <span key={s.id}><i className="sw" style={{ background: s.color }} />{s.label} <b>{s.n}</b></span>)}
          </div>
        </div>
        <p className="lead">
          {plural(toplay.length, 'game')} waiting in your backlog.{unknown > 0 && ` ${unknown} of them ${unknown === 1 ? 'has' : 'have'} no time estimate yet.`}
        </p>
      </section>

      <section className="card">
        <h2>Added vs beaten</h2>
        <p className="note">
          Last 12 months: you added {added} and beat {beat}, so the backlog {diff > 0 ? `grew by ${diff}` : diff < 0 ? `shrank by ${-diff}` : 'held steady'}.
          Drag across the chart for each month.
        </p>
        <LineChart months={months} series={series} />
      </section>

      <section className="facts">
        <div className="fact"><b>{avg === null ? '–' : plural(avg, 'day')}</b><span>{avg === null ? 'beat a game to see your average' : 'on average from adding a game to beating it'}</span></div>
        <div className="fact"><b>{fastest ? fastest.g.title : '–'}</b><span>{fastest ? `fastest finish, ${plural(fastest.d, 'day')}` : 'your fastest finish shows here'}</span></div>
      </section>

      <section className="card"><h2>Genres</h2><Bars rows={genreRows} color="var(--ink2)" /></section>
      <section className="card"><h2>How you rate</h2><Bars rows={ratingRows} color="var(--ink)" /></section>
    </>
  );
};

export default StatsView;
