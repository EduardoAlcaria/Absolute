import { useEffect, useState } from 'react';
import { Share2, Trash2 } from 'lucide-react';
import api from '../api';
import { STATUSES } from '../constants';
import Cover from './Cover';
import Sheet from './Sheet';

const detailsCache = new Map();

// One sheet holds every action for a game. game is a library row, or a search result when not yet added.
const GameSheet = ({ game, inLibrary, lists, onStatus, onRate, onToggleList, onNewList, onShare, onRemove, onClose }) => {
  const [details, setDetails] = useState(() => detailsCache.get(game.igdb_id) ?? null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (detailsCache.has(game.igdb_id)) return;
    let live = true;
    api.details(game.igdb_id)
      .then((d) => { detailsCache.set(game.igdb_id, d); if (live) setDetails(d); })
      .catch(() => live && setDetails({ failed: true }));
    return () => { live = false; };
  }, [game.igdb_id]);

  const hours = game.hours || details?.time_to_beat?.main;
  const meta = [game.genre, game.year].filter(Boolean).join(', ');
  const listIds = game.category_ids ?? [];

  return (
    <Sheet onClose={onClose}>
      {(close) => (
        <>
          <div className="sh-head">
            <Cover title={game.title} src={game.image_url} />
            <div>
              <h2 className="sh-t">{game.title}</h2>
              <p className="sh-m">{meta}{meta && hours ? <br /> : null}{hours ? `About ${hours} h to finish` : null}</p>
            </div>
          </div>

          <p className="lbl">{inLibrary ? 'Status' : 'Add to your library as'}</p>
          <div className="seg">
            {STATUSES.map((s) => (
              <button key={s.id} className="press" style={{ '--c': s.color }} aria-pressed={inLibrary && game.status === s.id}
                onClick={() => onStatus(s.id)}>
                <span className="dot" />{s.label}
              </button>
            ))}
          </div>

          {inLibrary && (
            <>
              <p className="lbl">Your rating</p>
              <div className="stars">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} className="press" aria-label={`${n} star${n > 1 ? 's' : ''}`} aria-pressed={(game.rating || 0) >= n}
                    onClick={() => onRate(game.rating === n ? 0 : n)}>★</button>
                ))}
              </div>

              <p className="lbl">Collections</p>
              <div className="chips wrap">
                {lists.map((l) => (
                  <button key={l.id} className="chip press" aria-pressed={listIds.includes(l.id)} onClick={() => onToggleList(l.id)}>{l.label}</button>
                ))}
                <button className="chip ghost press" onClick={onNewList}>New collection</button>
              </div>
            </>
          )}

          <p className="lbl">About</p>
          <div className="about">
            {!details && <p>Loading details…</p>}
            {details?.failed && <p>Details didn't load. Check your connection and open the game again.</p>}
            {details?.summary && (
              <>
                <p style={expanded ? undefined : { display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{details.summary}</p>
                {!expanded && details.summary.length > 220 && <button className="more" onClick={() => setExpanded(true)}>Read more</button>}
              </>
            )}
            {details && !details.failed && (
              <dl>
                {details.developers?.length > 0 && <><dt>Developer</dt><dd>{details.developers.join(', ')}</dd></>}
                {details.platforms?.length > 0 && <><dt>Platforms</dt><dd>{details.platforms.join(', ')}</dd></>}
                {details.time_to_beat?.completionist && <><dt>Completionist</dt><dd>About {details.time_to_beat.completionist} h</dd></>}
                {typeof details.steam_price === 'string' && <><dt>Steam price</dt><dd>{details.steam_price}</dd></>}
              </dl>
            )}
          </div>

          {inLibrary && (
            <div className="acts">
              <button className="press" onClick={onShare}><Share2 />Share card</button>
              <button className="press danger" onClick={() => { close(); onRemove(); }}><Trash2 />Remove</button>
            </div>
          )}
        </>
      )}
    </Sheet>
  );
};

export default GameSheet;
