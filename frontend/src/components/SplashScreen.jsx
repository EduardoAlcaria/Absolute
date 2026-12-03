import { useEffect } from 'react';
import api from '../api';
import eyeLogoAnimated from '../../svg/eye_logo_animated.svg';

// Stays up only until the on-device server answers (it used to wait a fixed 4 seconds).
const SplashScreen = ({ onComplete }) => {
  useEffect(() => {
    let live = true;
    const started = Date.now();
    const finish = () => setTimeout(() => live && onComplete(), Math.max(0, 600 - (Date.now() - started)));
    const poll = async () => {
      while (live && Date.now() - started < 15000) {
        try { await api.health(); return finish(); } catch { await new Promise((r) => setTimeout(r, 300)); }
      }
      finish(); // give up waiting: the library shows a connection message instead
    };
    poll();
    return () => { live = false; };
  }, [onComplete]);

  return (
    <div className="splash">
      <img src={eyeLogoAnimated} alt="" />
      <p>Absolute</p>
    </div>
  );
};

export default SplashScreen;
