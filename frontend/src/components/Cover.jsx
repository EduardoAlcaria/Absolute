const hue = (s = '') => { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };

// Gradient with the title shows while the art loads, and stays if a game has no art.
const Cover = ({ title = '', src }) => (
  <div className="cover" style={{ '--h': hue(title) }}>
    <span className="glyph" aria-hidden="true">{title[0]}</span>
    <span className="ct">{title}</span>
    {src && <img src={src} alt="" loading="lazy" decoding="async" onLoad={(e) => e.currentTarget.classList.add('ok')} />}
  </div>
);

export default Cover;
