import { useEffect, useRef, useState } from 'react';
import { Check, Eye, Search, X } from 'lucide-react';
import api from '../api';
import { STATUSES, STATUS } from '../constants';
import Cover from './Cover';
import Ring from './Ring';

const norm = (s = '') => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, '');
const lastAct = (g) => g.beaten_at || g.started_at || g.added_at || '';
const byRecent = (a, b) => lastAct(b).localeCompare(lastAct(a));
const dayOf = (date) => (date ? Math.floor((Date.now() - new Date(date.replace(' ', 'T') + 'Z')) / 864e5) + 1 : null);

const searchCache = new Map();

const Tile = ({ g, sel }) => {
  const s = STATUS[g.status] ?? STATUSES[0];
  const picked = sel?.has(g.id);
  return (
    <button className={`tile press${picked ? ' sel' : ''}`} data-game={g.id} aria-label={`${g.title}, ${s.label}`}>
      <Cover title={g.title} src={g.image_url} />
      {sel && <span className={`check${picked ? ' on' : ''}`}>{picked && <Check />}</span>}
      <div className="t">{g.title}</div>
      <div className="sub">
        <span className="dot" style={{ background: s.color }} />{s.label}
        {g.status === 'beaten' && g.rating > 0 && <> <span className="star">★</span>{g.rating}</>}
      </div>
    </button>
  );
};

const Row = ({ title, sub, src, onOpen, action }) => (
  <div className="row">
    <button className="rowmain press" onClick={onOpen}>
      <Cover title={title} src={src} />
      <span className="mid"><b>{title}</b><span>{sub}</span></span>
    </button>
    {action}
  </div>
);

const SearchResults = ({ query, games, ownedIgdb, onOpen, onOpenResult, onAdd }) => {
  const q = norm(query.trim());
  const [remote, setRemote] = useState({ q: null, items: [], error: false });
  const [added, setAdded] = useState(() => new Set());

  useEffect(() => {
    if (searchCache.has(q)) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      api.search(query.trim(), ctrl.signal)
        .then((items) => { searchCache.set(q, items); setRemote({ q, items, error: false }); })
        .catch((e) => e.name !== 'AbortError' && setRemote({ q, items: [], error: true }));
    }, 250);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q, query]);

  const mine = games.filter((g) => norm(g.title).includes(q));
  const items = searchCache.get(q) ?? (remote.q === q ? remote.items : null);
  const failed = !searchCache.has(q) && remote.q === q && remote.error;
  const results = items && items.filter((r) => !ownedIgdb.has(r.id) || added.has(r.id));

  return (
    <>
      {mine.length > 0 && (
        <>
          <h2 className="sec-h">In your library</h2>
          {mine.map((g) => <Row key={g.id} title={g.title} src={g.image_url} sub={STATUS[g.status]?.label} onOpen={() => onOpen(g)} />)}
        </>
      )}
      <h2 className="sec-h">Add from IGDB</h2>
      {!results && <><div className="skel" /><div className="skel" /></>}
      {failed && <p className="empty">Search didn't work. Check your connection and try again.</p>}
      {results && !failed && results.length === 0 && <p className="empty">No game called “{query.trim()}”. Check the spelling or try fewer words.</p>}
      {results?.map((r) => (
        <Row key={r.id} title={r.name} src={r.cover_url} sub={[r.genre, r.year].filter(Boolean).join(', ')} onOpen={() => onOpenResult(r)}
          action={added.has(r.id)
            ? <span className="added">Added</span>
            : <button className="add press" onClick={() => { setAdded((s) => new Set(s).add(r.id)); onAdd(r); }}>Add</button>} />
      ))}
    </>
  );
};

const Home = ({ games, counts, onOpen }) => {
  const playing = games.filter((g) => g.status === 'playing').sort(byRecent);
  const f = playing[0];
  const toplay = games.filter((g) => g.status === 'to-play');
  const shortest = toplay.filter((g) => g.hours > 0).sort((a, b) => a.hours - b.hours)[0];
  const next = shortest || toplay.slice().sort((a, b) => (a.added_at || '').localeCompare(b.added_at || ''))[0];
  const pct = counts.all ? Math.round((counts.beaten / counts.all) * 100) : 0;
  const day = f && dayOf(f.started_at);
  return (
    <>
      <div className="home">
        {f && (
          <button className="feat press" onClick={() => onOpen(f)}>
            <Cover title={f.title} src={f.art_url || f.image_url} />
            <div className="feat-in">
              <span className="tag">{day ? `Playing now, day ${day}` : 'Playing now'}</span>
              <div><b>{f.title}</b><small>{[f.genre, f.hours ? `about ${f.hours} h to finish` : ''].filter(Boolean).join(', ')}</small></div>
            </div>
          </button>
        )}
        <div className="duo">
          {next ? (
            <button className="mint press" onClick={() => onOpen(next)}>
              <span className="k">Up next</span><b>{next.title}</b>
              <span>{shortest ? `Shortest game in your backlog, about ${next.hours} h` : 'Waiting the longest in your backlog'}</span>
            </button>
          ) : <div className="ringcard"><span>Nothing waiting. Search to add your next game.</span></div>}
          <div className="ringcard">
            <Ring segs={[{ v: counts.beaten, c: 'var(--beaten)' }, { v: counts.all - counts.beaten, c: 'transparent' }]} size={84} stroke={9}>
              <b style={{ fontSize: 20 }}>{pct}%</b>
            </Ring>
            <span>Beaten<br /><b>{counts.beaten} of {counts.all}</b></span>
          </div>
        </div>
      </div>
      {playing.length > 1 && (
        <>
          <h2 className="sec-h">Also playing</h2>
          <div className="shelf">
            {playing.slice(1).map((g) => (
              <button key={g.id} className="tile press" onClick={() => onOpen(g)}>
                <Cover title={g.title} src={g.art_url || g.image_url} />
                <div className="meta"><b>{g.title}</b>{dayOf(g.started_at) && <span>Day {dayOf(g.started_at)}</span>}</div>
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
};

const LibraryView = ({ games, ownedIgdb, loadError, filter, onFilter, query, onQuery, sel, onToggleSelect, onStartSelect, onOpen, onOpenResult, onAdd }) => {
  const press = useRef({ timer: null, x: 0, y: 0, fired: false });
  const counts = { all: games.length };
  STATUSES.forEach((s) => { counts[s.id] = games.filter((g) => g.status === s.id).length; });
  const shown = (filter === 'all' ? games : games.filter((g) => g.status === filter)).slice().sort(byRecent);
  const searching = query.trim().length > 0;

  // long press a cover to start selecting; a moved finger cancels it so scrolling never selects
  const gridHandlers = {
    onPointerDown: (e) => {
      const p = press.current;
      p.fired = false;
      const t = e.target.closest('[data-game]');
      if (!t || sel) return;
      p.x = e.clientX; p.y = e.clientY;
      p.timer = setTimeout(() => { p.timer = null; p.fired = true; navigator.vibrate?.(12); onStartSelect(Number(t.dataset.game)); }, 420);
    },
    onPointerMove: (e) => {
      const p = press.current;
      if (p.timer && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) { clearTimeout(p.timer); p.timer = null; }
    },
    onPointerUp: () => { clearTimeout(press.current.timer); press.current.timer = null; },
    onPointerCancel: () => { clearTimeout(press.current.timer); press.current.timer = null; },
    onContextMenu: (e) => e.preventDefault(),
    onClick: (e) => {
      const t = e.target.closest('[data-game]');
      if (!t || press.current.fired) { press.current.fired = false; return; }
      const id = Number(t.dataset.game);
      if (sel) onToggleSelect(id); else onOpen(games.find((g) => g.id === id));
    },
  };

  return (
    <>
      <header className="top">
        <p className="hello">{new Date().toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <div className="brand"><Eye strokeWidth={2.6} />Absolute</div>
        <label className="search">
          <Search size={20} />
          <input type="text" inputMode="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false}
            placeholder="Search your games or add new" value={query} onChange={(e) => onQuery(e.target.value)} />
          {query && <button className="icon press" type="button" aria-label="Clear search" onClick={() => onQuery('')}><X /></button>}
        </label>
      </header>

      {searching ? (
        <SearchResults query={query} games={games} ownedIgdb={ownedIgdb} onOpen={onOpen} onOpenResult={onOpenResult} onAdd={onAdd} />
      ) : (
        <>
          {!sel && games.length > 0 && <Home games={games} counts={counts} onOpen={onOpen} />}
          <div className="chips" role="group" aria-label="Filter by status">
            {[['all', 'All'], ...STATUSES.map((s) => [s.id, s.label])].map(([id, label]) => (
              <button key={id} className="chip press" aria-pressed={filter === id} onClick={() => onFilter(id)}>
                {label}<span className="n">{counts[id]}</span>
              </button>
            ))}
          </div>
          {loadError && <p className="empty">Can't reach the game server. Close the app and open it again.</p>}
          {!loadError && (shown.length
            ? <div className="grid" {...gridHandlers}>{shown.map((g) => <Tile key={g.id} g={g} sel={sel} />)}</div>
            : <p className="empty">{games.length ? 'No games with this status.' : 'Your library is empty. Search above to add your first game.'}</p>)}
        </>
      )}
    </>
  );
};

export default LibraryView;
