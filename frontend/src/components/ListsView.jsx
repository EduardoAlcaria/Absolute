import { ChevronLeft } from 'lucide-react';
import Cover from './Cover';

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const gamesIn = (games, listId) => games.filter((g) => g.category_ids?.includes(listId));

const ListsView = ({ games, lists, openId, onOpenList, onNewList, onRename, onDelete, onOpenGame }) => {
  const list = lists.find((l) => l.id === openId);

  if (list) {
    const gs = gamesIn(games, list.id);
    return (
      <>
        <header className="top">
          <div className="toprow">
            <button className="back press" onClick={() => onOpenList(null)}><ChevronLeft />Lists</button>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="pill press" onClick={() => onRename(list)}>Rename</button>
              <button className="pill press danger" onClick={() => onDelete(list)}>Delete</button>
            </div>
          </div>
          <h1 className="h1" style={{ marginTop: 8 }}>{list.label}</h1>
        </header>
        <p className="ldesc">{plural(gs.length, 'game')}. Add games from any game's page.</p>
        {gs.length > 0 && (
          <div className="grid">
            {gs.map((g) => (
              <button key={g.id} className="tile press" onClick={() => onOpenGame(g)}>
                <Cover title={g.title} src={g.image_url} />
                <div className="t">{g.title}</div>
              </button>
            ))}
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <header className="top"><div className="toprow"><h1 className="h1">Lists</h1><button className="pill press" onClick={onNewList}>New list</button></div></header>
      <div className="lists">
        {lists.length === 0 && <p className="empty">No lists yet. Make one to group games your way, like “Couch co-op”.</p>}
        {lists.map((l) => {
          const gs = gamesIn(games, l.id);
          const hrs = Math.round(gs.reduce((a, g) => a + (g.hours || 0), 0));
          return (
            <button key={l.id} className="lcard press" onClick={() => onOpenList(l.id)}>
              <div className="fan">{gs.slice(0, 3).map((g) => <Cover key={g.id} title={g.title} src={g.image_url} />)}</div>
              <div><b>{l.label}</b><span>{plural(gs.length, 'game')}{hrs ? `, about ${hrs} h` : ''}</span></div>
            </button>
          );
        })}
      </div>
    </>
  );
};

export default ListsView;
