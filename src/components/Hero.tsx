import { useEffect, useState } from 'react';
import { Focusable } from '../tv/focus';
import type { Pick } from '../data/trending';

/* Hero banner: big backdrop, title, rating, overview — the "what's on" moment. */

export function Hero({ pick, onOpen }: { pick: Pick | null; onOpen?: (p: Pick) => void }) {
  if (!pick) return <div className="hero hero-empty" />;
  return (
    <Focusable className="hero" onSelect={() => onOpen && onOpen(pick)}>
      {pick.poster && <img className="hero-poster" src={pick.poster} alt="" draggable={false} />}
      <div className="hero-scrim" />
      <div className="hero-info">
        <div className="hero-kicker">Trending{pick.year ? ' · ' + pick.year : ''}</div>
        <div className="hero-title">{pick.title}</div>
        {pick.rating > 0 && <div className="hero-rating">★ {pick.rating.toFixed(1)}</div>}
        {pick.overview && <div className="hero-overview">{pick.overview}</div>}
        <div className="hero-cta">Press OK to open</div>
      </div>
    </Focusable>
  );
}

/** Rotates picks on a timer; returns the current one. */
export function useHeroPick(picks: Pick[], intervalMs = 12000): Pick | null {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (picks.length < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % picks.length), intervalMs);
    return () => clearInterval(t);
  }, [picks.length, intervalMs]);
  return picks[i] || null;
}
