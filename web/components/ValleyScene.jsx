import { useEffect, useRef, useState } from 'react';
import { Heart, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import brook from '../assets/brook.mp3';

function Ambience() {
  const sound = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const track = sound.current;
    return () => track.pause();
  }, []);

  function toggle() {
    const track = sound.current;
    if (!track.paused) return track.pause();
    setError(false);
    track.play().catch((e) => {
      if (e.name !== 'AbortError') setError(true);
    });
  }

  return (
    <>
      <audio
        ref={sound}
        src={brook}
        preload="none"
        loop
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setPlaying(false)}
      />
      <button type="button" aria-pressed={playing} onClick={toggle}>
        {playing ? <Volume2 size={17} /> : <VolumeX size={17} />}
        {error ? 'Retry sound' : 'Nature sounds'}
      </button>
    </>
  );
}

export default function ValleyScene() {
  const [pets, setPets] = useState(0);
  const [preference] = useState(() => matchMedia('(prefers-reduced-motion: reduce)'));
  const [paused, setPaused] = useState(
    () => preference.matches || localStorage.getItem('gatego-motion') === 'paused'
  );
  useEffect(() => {
    const followPreference = () =>
      setPaused(preference.matches || localStorage.getItem('gatego-motion') === 'paused');
    preference.addEventListener('change', followPreference);
    return () => preference.removeEventListener('change', followPreference);
  }, [preference]);

  function toggleMotion() {
    const next = paused ? 'playing' : 'paused';
    localStorage.setItem('gatego-motion', next);
    setPaused(!paused);
  }

  return (
    <div className="valley" data-paused={paused}>
      <div className="panorama">
        <svg className="flock" aria-hidden="true" viewBox="0 0 100 48">
          <path d="M0 25q9 -1 15 5 4 -8 16 -10 -11 5 -15 15Q11 28 0 25" />
          <path d="M37 2q9 0 13 4 5 -6 13 -6 -9 4 -12 11Q46 5 37 2" />
          <path d="M67 35q9 -2 16 3 5 -7 16 -8 -10 4 -15 13Q77 36 67 35" />
        </svg>
        <div className="breeze" aria-hidden="true">
          {Array.from({ length: 9 }, (_, i) => (
            <i key={i} style={{ left: 58 + i * 5 + '%', animationDelay: -i * 5.7 + 's' }} />
          ))}
        </div>
        <svg className="steam" aria-hidden="true" viewBox="0 0 80 100">
          <path d="M33 100 C60 70 10 68 38 28 Q48 16 39 4" />
          <path d="M45 100 C75 77 22 55 54 26 Q60 16 54 5" />
        </svg>
        <button
          type="button"
          className="desk-cat"
          title="Pet the cat"
          aria-label="Pet the cat"
          onClick={() => setPets((count) => count + 1)}
        >
          {pets > 0 && (
            <span key={pets} onAnimationEnd={() => setPets(0)}>
              <Heart fill="currentColor" />
            </span>
          )}
        </button>
      </div>
      <div className="scene-controls">
        <Ambience />
        <button
          type="button"
          onClick={toggleMotion}
          aria-label={paused ? 'Play animation' : 'Pause animation'}
          title={paused ? 'Play animation' : 'Pause animation'}
        >
          {paused ? <Play size={15} /> : <Pause size={15} />}
        </button>
      </div>
    </div>
  );
}
