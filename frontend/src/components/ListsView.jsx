import { useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { STATUSES, STATUS } from '../constants';
import Cover from './Cover';

const gamesIn = (games, listId) => games.filter((g) => g.category_ids?.includes(listId));
const countBy = (gs) => Object.fromEntries(STATUSES.map((s) => [s.id, gs.filter((g) => g.status === s.id).length]));

// thin status bar: how a collection splits into to play / playing / beaten
const Split = ({ gs }) => {
  const c = countBy(gs);
  if (!gs.length) return null;
  return (
    <div className="sbar" style={{ height: 6, margin: '10px 0 0' }} aria-hidden="true">
      {STATUSES.map((s) => c[s.id] > 0 && <i key={s.id} style={{ flex: c[s.id], background: s.color }} />)}
    </div>
  );
};

const ListsView = ({ games, lists, openId, onOpenList, onNewList, onRename, onDelete, onOpenGame }) => {
  const [f, setF] = useState({ id: null, s: 'all' });
  const filter = f.id === openId ? f.s : 'all';
  const list = lists.find((l) => l.id === openId);

  if (list) {
    const gs = gamesIn(games, list.id);
    const c = countBy(gs);
    const shown = filter === 'all' ? gs : gs.filter((g) => g.status === filter);
    return (
      <>
        <header className="top">
          <div className="toprow">
            <button className="back press" onClick={() => onOpenList(null)}><ChevronLeft />Collections</button>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="pill press" onClick={() => onRename(list)}>Rename</button>
              <button className="pill press danger" onClick={() => onDelete(list)}>Delete</button>
            </div>
          </div>
          <h1 className="h1" style={{ marginTop: 8 }}>{list.label}</h1>
        </header>
        {gs.length === 0 ? (
          <p className="ldesc">Empty. Open any game and tap this collection to add it.</p>
        ) : (
          <div className="chips" role="group" aria-label="Filter by status">
            {[['all', 'All', gs.length], ...STATUSES.map((s) => [s.id, s.label, c[s.id]])].map(([id, label, n]) => (
              <button key={id} className="chip press" aria-pressed={filter === id} onClick={() => setF({ id: openId, s: id })}>
                {label}<span className="n">{n}</span>
              </button>
            ))}
          </div>
        )}
        {gs.length > 0 && (shown.length ? (
          <div className="grid">
            {shown.map((g) => {
              const s = STATUS[g.status] ?? STATUSES[0];
              return (
                <button key={g.id} className="tile press" onClick={() => onOpenGame(g)}>
                  <Cover title={g.title} src={g.image_url} />
                  <div className="t">{g.title}</div>
                  <div className="sub"><span className="dot" style={{ background: s.color }} />{s.label}</div>
                </button>
              );
            })}
          </div>
        ) : <p className="empty">No games with this status in {list.label}.</p>)}
      </>
    );
  }

  return (
    <>
      <header className="top"><div className="toprow"><h1 className="h1">Collections</h1><button className="pill press" onClick={onNewList}>New collection</button></div></header>
      <div className="lists">
        {lists.length === 0 && <p className="empty">No collections yet. Make one to group games your way, like “Couch co-op”.</p>}
        {lists.map((l) => {
          const gs = gamesIn(games, l.id);
          const c = countBy(gs);
          return (
            <button key={l.id} className="lcard press" onClick={() => onOpenList(l.id)}>
              <div className="fan">{gs.slice(0, 3).map((g) => <Cover key={g.id} title={g.title} src={g.image_url} />)}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <b>{l.label}</b>
                <span>{gs.length ? STATUSES.filter((s) => c[s.id]).map((s) => `${c[s.id]} ${s.label.toLowerCase()}`).join(', ') : 'Empty'}</span>
                <Split gs={gs} />
              </div>
            </button>
          );
        })}
      </div>
    </>
  );
};

export default ListsView;
