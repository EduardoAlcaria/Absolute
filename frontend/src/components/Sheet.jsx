import { useEffect, useRef, useState } from 'react';

// Bottom sheet. Close by tapping outside, pressing Escape, or dragging the handle or header down.
// children can be a function that receives close(), so content can animate the sheet out.
const Sheet = ({ children, onClose }) => {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);
  const [closing, setClosing] = useState(false);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  const close = () => setClosing(true);

  useEffect(() => {
    if (!closing) return;
    if (ref.current) ref.current.style.transform = '';
    const t = setTimeout(() => onCloseRef.current(), 280);
    return () => clearTimeout(t);
  }, [closing]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setShown(true));
    const onKey = (e) => e.key === 'Escape' && setClosing(true);
    document.body.style.overflow = 'hidden';
    addEventListener('keydown', onKey);
    return () => { cancelAnimationFrame(raf); document.body.style.overflow = ''; removeEventListener('keydown', onKey); };
  }, []);

  const onPointerDown = (e) => {
    if (!e.target.closest('.grab,.sh-head')) return;
    const el = ref.current;
    const y0 = e.clientY;
    const t0 = performance.now();
    let dy = 0;
    el.classList.add('drag');
    el.setPointerCapture(e.pointerId);
    const move = (ev) => { dy = Math.max(0, ev.clientY - y0); el.style.transform = `translateY(${dy}px)`; };
    const up = () => {
      el.classList.remove('drag');
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      const speed = dy / (performance.now() - t0);
      if (dy > 110 || (speed > 0.6 && dy > 30)) close();
      else el.style.transform = '';
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  return (
    <>
      <div className={`scrim${shown && !closing ? ' on' : ''}`} onClick={close} />
      <div ref={ref} className={`sheet${shown && !closing ? ' on' : ''}`} role="dialog" aria-modal="true" onPointerDown={onPointerDown}>
        <div className="grab"><i /></div>
        {typeof children === 'function' ? children(close) : children}
      </div>
    </>
  );
};

export const NameSheet = ({ title, button, initial = '', onSave, onClose }) => {
  const [name, setName] = useState(initial);
  const [error, setError] = useState(false);
  const input = useRef(null);
  useEffect(() => { const t = setTimeout(() => input.current?.focus(), 320); return () => clearTimeout(t); }, []);
  return (
    <Sheet onClose={onClose}>
      {(close) => {
        const save = () => { const v = name.trim(); if (!v) { setError(true); input.current?.focus(); return; } onSave(v); close(); };
        return (
          <>
            <h2 className="sh-t" style={{ marginBottom: 14 }}>{title}</h2>
            <input ref={input} className="field" maxLength={40} placeholder="Collection name" value={name} enterKeyHint="done"
              onChange={(e) => { setName(e.target.value); setError(false); }} onKeyDown={(e) => e.key === 'Enter' && save()} />
            {error && <p className="err">Give the collection a name.</p>}
            <button className="primary press" onClick={save}>{button}</button>
          </>
        );
      }}
    </Sheet>
  );
};

export default Sheet;
