import { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, Layers, LayoutGrid, X } from 'lucide-react';
import api from './api';
import { LEGACY_LIST_KEY, STATUS } from './constants';
import SplashScreen from './components/SplashScreen';
import LibraryView from './components/LibraryView';
import StatsView from './components/StatsView';
import ListsView from './components/ListsView';
import GameSheet from './components/GameSheet';
import Sheet, { NameSheet } from './components/Sheet';
import ShareSheet from './components/ShareSheet';

const TABS = [['library', 'Library', LayoutGrid], ['stats', 'Stats', BarChart3], ['lists', 'Collections', Layers]];
const UNDO_MS = 4500;
const nowSql = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

const readLegacyLinks = () => {
  try { return JSON.parse(localStorage.getItem(LEGACY_LIST_KEY) || 'null'); } catch { return null; }
};

const App = () => {
  const [ready, setReady] = useState(false);
  const [games, setGames] = useState([]);
  const [lists, setLists] = useState([]);
  const [loadError, setLoadError] = useState(false);
  const [tab, setTab] = useState('library');
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [sel, setSel] = useState(null);
  const [openList, setOpenList] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const pending = useRef(new Map()); // deferred deletes, so Undo needs no restore endpoint
  const onReady = useCallback(() => setReady(true), []);
  const gamesRef = useRef(games);
  useEffect(() => { gamesRef.current = games; }, [games]);

  const showToast = useCallback((msg, action, onAction) => {
    clearTimeout(toastTimer.current);
    setToast({ msg, action, onAction, key: Date.now() });
    toastTimer.current = setTimeout(() => setToast(null), UNDO_MS);
  }, []);
  const fail = (what) => showToast(`Couldn't ${what}. Check the connection and try again.`);

  const patchLocal = (id, patch) => setGames((gs) => gs.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  const replaceGame = (row) => setGames((gs) => gs.map((g) => (g.id === row.id ? row : g)));
  const mergeMeta = (rows) => {
    if (!rows?.length) return;
    const byId = new Map(rows.map((r) => [r.id, r]));
    setGames((gs) => gs.map((g) => (byId.has(g.id) ? { ...g, hours: byId.get(g.id).hours, art_url: byId.get(g.id).art_url } : g)));
  };

  // deferred deletes run now if the app goes to the background, so nothing comes back on the next launch
  useEffect(() => {
    const flush = () => { if (document.visibilityState === 'hidden') pending.current.forEach((p) => { clearTimeout(p.t); p.run(); }); };
    document.addEventListener('visibilitychange', flush);
    return () => document.removeEventListener('visibilitychange', flush);
  }, []);
  const defer = (run, undoMsg, undo) => {
    const key = Symbol();
    const job = { run: () => { pending.current.delete(key); run(); } };
    job.t = setTimeout(job.run, UNDO_MS);
    pending.current.set(key, job);
    showToast(undoMsg, 'Undo', () => { clearTimeout(job.t); pending.current.delete(key); undo(); });
  };

  useEffect(() => {
    if (!ready) return;
    (async () => {
      try {
        const [gs, cats] = await Promise.all([api.getGames(), api.getLists()]);
        let rows = gs;
        const legacy = readLegacyLinks();
        if (legacy) { // one-time move of list links from localStorage into the database
          const known = new Set(cats.map((c) => c.id));
          for (const [gid, cids] of Object.entries(legacy)) {
            const valid = (cids || []).filter((c) => known.has(c));
            if (valid.length && rows.some((g) => g.id === Number(gid))) {
              const row = await api.setGameLists(Number(gid), valid);
              rows = rows.map((g) => (g.id === row.id ? row : g));
            }
          }
          localStorage.removeItem(LEGACY_LIST_KEY);
        }
        setGames(rows);
        setLists(cats.filter((c) => !c.is_default));
        if (rows.some((g) => g.hours == null)) api.fillMeta().then(mergeMeta).catch(() => {});
      } catch {
        setLoadError(true);
      }
    })();
  }, [ready]);

  /* ---------- game actions ---------- */
  const addGame = async (r, status = 'to-play') => {
    const tempId = -r.id;
    const at = nowSql();
    setGames((gs) => [...gs, {
      id: tempId, igdb_id: r.id, title: r.name, genre: r.genre || '', image_url: r.cover_url || '', art_url: r.art_url || '',
      status, rating: null, hours: null, added_at: at, started_at: status !== 'to-play' ? at : null, beaten_at: status === 'beaten' ? at : null, category_ids: [],
    }]);
    const saving = api.addGame({ igdb_id: r.id, title: r.name, genre: r.genre || '', image_url: r.cover_url || '', art_url: r.art_url || '', status }).catch(() => null);
    showToast(`Added to ${STATUS[status].label}`, 'Undo', async () => {
      setGames((gs) => gs.filter((g) => g.igdb_id !== r.id));
      const saved = await saving;
      if (saved) api.deleteGame(saved.id).catch(() => {});
    });
    const saved = await saving;
    if (!saved) { setGames((gs) => gs.filter((g) => g.id !== tempId)); return fail('add the game'); }
    setGames((gs) => gs.map((g) => (g.id === tempId ? saved : g)));
    if (saved.hours == null) api.fillMeta().then(mergeMeta).catch(() => {});
  };

  const savedOnly = (g) => { if (g.id < 0) { showToast('Still saving this game. Try again in a moment.'); return false; } return true; };

  const setStatus = async (g, st) => {
    if (g.status === st || !savedOnly(g)) return;
    patchLocal(g.id, { status: st, started_at: st !== 'to-play' ? g.started_at || nowSql() : g.started_at, beaten_at: st === 'beaten' ? g.beaten_at || nowSql() : null });
    try { replaceGame(await api.updateGame(g.id, { status: st })); } catch { patchLocal(g.id, g); fail('change the status'); }
  };

  const rate = async (g, r) => {
    if (!savedOnly(g)) return;
    patchLocal(g.id, { rating: r });
    try { await api.updateGame(g.id, { rating: r }); } catch { patchLocal(g.id, { rating: g.rating }); fail('save the rating'); }
  };

  const setGameLists = async (g, ids) => {
    patchLocal(g.id, { category_ids: ids });
    try { replaceGame(await api.setGameLists(g.id, ids)); } catch { patchLocal(g.id, { category_ids: g.category_ids }); fail('update the collection'); }
  };
  const toggleList = (g, listId) => {
    if (!savedOnly(g)) return;
    const ids = g.category_ids || [];
    setGameLists(g, ids.includes(listId) ? ids.filter((x) => x !== listId) : [...ids, listId]);
  };
  const addToList = (gameIds, listId) => gameIds.forEach((id) => {
    const g = gamesRef.current.find((x) => x.id === id);
    if (g && !g.category_ids?.includes(listId)) setGameLists(g, [...(g.category_ids || []), listId]);
  });

  const removeGames = (ids) => {
    const removed = gamesRef.current.filter((g) => ids.includes(g.id));
    setGames((gs) => gs.filter((g) => !ids.includes(g.id)));
    defer(() => ids.forEach((id) => api.deleteGame(id).catch(() => {})),
      ids.length === 1 ? `Removed ${removed[0]?.title}` : `Removed ${ids.length} games`,
      () => setGames((gs) => [...gs, ...removed]));
  };

  /* ---------- list actions ---------- */
  const newList = (gameIds = [], reopen = null) => setSheet({
    kind: 'name', title: 'New collection', button: 'Create collection',
    onSave: async (name) => {
      try {
        const l = await api.addList(`l${Date.now().toString(36)}`, name);
        setLists((ls) => [...ls, l]);
        addToList(gameIds, l.id);
        setSel(null);
        showToast(gameIds.length ? `Created ${name} with ${plural(gameIds.length, 'game')}` : `Created ${name}`);
      } catch { fail('create the collection'); }
    },
    after: reopen,
  });

  const renameList = (l) => setSheet({
    kind: 'name', title: 'Rename collection', button: 'Save name', initial: l.label,
    onSave: async (name) => {
      setLists((ls) => ls.map((x) => (x.id === l.id ? { ...x, label: name } : x)));
      try { await api.renameList(l.id, name); } catch { setLists((ls) => ls.map((x) => (x.id === l.id ? l : x))); fail('rename the collection'); }
    },
  });

  const deleteList = (l) => {
    const before = gamesRef.current.filter((g) => g.category_ids?.includes(l.id)).map((g) => ({ id: g.id, ids: g.category_ids }));
    setLists((ls) => ls.filter((x) => x.id !== l.id));
    setGames((gs) => gs.map((g) => (g.category_ids?.includes(l.id) ? { ...g, category_ids: g.category_ids.filter((c) => c !== l.id) } : g)));
    setOpenList(null);
    defer(() => api.deleteList(l.id).catch(() => {}), `Deleted ${l.label}`, () => {
      setLists((ls) => [...ls, l]);
      setGames((gs) => gs.map((g) => { const b = before.find((x) => x.id === g.id); return b ? { ...g, category_ids: b.ids } : g; }));
    });
  };

  /* ---------- navigation ---------- */
  const goTab = (id) => { setTab(id); setOpenList(null); setSel(null); scrollTo(0, 0); };
  const openGame = (g) => g && setSheet({ kind: 'game', igdb: g.igdb_id });
  const toggleSelect = (id) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n.size ? n : null; });

  if (!ready) return <SplashScreen onComplete={onReady} />;

  const ownedIgdb = new Set(games.map((g) => g.igdb_id));
  const sheetGame = sheet?.kind === 'game' && (games.find((g) => g.igdb_id === sheet.igdb) || sheet.result);
  const inLibrary = sheet?.kind === 'game' && games.some((g) => g.igdb_id === sheet.igdb);

  return (
    <>
      <main id="view">
        {tab === 'library' && (
          <LibraryView games={games} ownedIgdb={ownedIgdb} loadError={loadError} filter={filter} onFilter={setFilter}
            query={query} onQuery={setQuery} sel={sel} onToggleSelect={toggleSelect} onStartSelect={(id) => setSel(new Set([id]))}
            onOpen={openGame}
            onOpenResult={(r) => setSheet({ kind: 'game', igdb: r.id, result: { igdb_id: r.id, title: r.name, image_url: r.cover_url, genre: r.genre, year: r.year, _r: r } })}
            onAdd={(r) => addGame(r)} />
        )}
        {tab === 'stats' && <StatsView games={games} />}
        {tab === 'lists' && (
          <ListsView games={games} lists={lists} openId={openList} onOpenList={(id) => { setOpenList(id); scrollTo(0, 0); }}
            onNewList={() => newList()} onRename={renameList} onDelete={deleteList} onOpenGame={openGame} />
        )}
      </main>

      {sel && tab === 'library' && (
        <div className="selbar">
          <span>{sel.size} selected</span>
          <button className="press" onClick={() => setSheet({ kind: 'pick', ids: [...sel] })}>Add to collection</button>
          <button className="press danger" onClick={() => { removeGames([...sel]); setSel(null); }}>Remove</button>
          <button className="icon press" aria-label="Stop selecting" onClick={() => setSel(null)}><X /></button>
        </div>
      )}

      <div className={`toast${toast ? ' on' : ''}`} role="status" aria-live="polite">
        {toast && <>
          <span>{toast.msg}</span>
          {toast.action && <button className="press" onClick={() => { toast.onAction(); setToast(null); }}>{toast.action}</button>}
        </>}
      </div>

      <nav className="nav" aria-label="Main">
        {TABS.map(([id, label, Icon]) => (
          <button key={id} aria-current={tab === id ? 'page' : undefined} aria-label={label} onClick={() => goTab(id)}>
            <Icon /><span>{label}</span>
          </button>
        ))}
      </nav>

      {sheetGame && (
        <GameSheet key={sheet.igdb} game={sheetGame} inLibrary={inLibrary} lists={lists}
          onStatus={(st) => (inLibrary ? setStatus(sheetGame, st) : addGame(sheetGame._r, st))}
          onRate={(r) => rate(sheetGame, r)}
          onToggleList={(id) => toggleList(sheetGame, id)}
          onNewList={() => savedOnly(sheetGame) && newList([sheetGame.id], { kind: 'game', igdb: sheetGame.igdb_id })}
          onShare={() => setSheet({ kind: 'share', game: { ...sheetGame, image: sheetGame.image_url } })}
          onRemove={() => removeGames([sheetGame.id])}
          onClose={() => setSheet(null)} />
      )}

      {sheet?.kind === 'name' && (
        <NameSheet title={sheet.title} button={sheet.button} initial={sheet.initial} onSave={sheet.onSave}
          onClose={() => setSheet(sheet.after)} />
      )}

      {sheet?.kind === 'pick' && (
        <Sheet onClose={() => setSheet(null)}>
          {(close) => (
            <>
              <h2 className="sh-t" style={{ marginBottom: 10 }}>Add {plural(sheet.ids.length, 'game')} to</h2>
              {lists.map((l) => (
                <button key={l.id} className="prow press" onClick={() => {
                  addToList(sheet.ids, l.id); setSel(null); close(); showToast(`Added ${plural(sheet.ids.length, 'game')} to ${l.label}`);
                }}>
                  {l.label}<span>{plural(games.filter((g) => g.category_ids?.includes(l.id)).length, 'game')}</span>
                </button>
              ))}
              <button className="primary press" onClick={() => newList(sheet.ids)}>New collection</button>
            </>
          )}
        </Sheet>
      )}

      {sheet?.kind === 'share' && <ShareSheet game={sheet.game} onClose={() => setSheet(null)} />}
    </>
  );
};

export default App;
