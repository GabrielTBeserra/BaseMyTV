import { useEffect, useState } from 'react';
import { FocusProvider } from './tv/focus';
import { AppShelf, listInputs, type TVInput } from './components/AppShelf';
import { Clock, WeatherChip } from './components/Chrome';
import { Hero, useHeroPick } from './components/Hero';
import { trendingMovies, type Pick } from './data/trending';
import { prefs } from './state/prefs';
import { tvZone } from './tv/webos';
import './styles/tv.css';

/*
 * BaseMyTV demo app: top chrome (clock + weather), a hero banner from TMDB
 * trending, and the app shelf. Replace the hero/picks with your own content —
 * the focus engine, shelf and packaging are the reusable part.
 */

const GEO_KEY = 'geo';

export default function App() {
  const [inputs, setInputs] = useState<TVInput[]>([]);
  const [picks, setPicks] = useState<Pick[]>([]);
  const hero = useHeroPick(picks);
  const geo = prefs.get<{ lat: number; lon: number; city: string } | null>(GEO_KEY, null);
  const zone = tvZone();

  useEffect(() => {
    listInputs().then(setInputs);
    trendingMovies().then((r) => r.length && setPicks(r));
  }, []);

  // Browser preview hint: geo defaults to somewhere neutral until config.properties sets it.
  const lat = geo?.lat ?? 40.7128;
  const lon = geo?.lon ?? -74.006;
  const city = geo?.city || '';

  return (
    <FocusProvider>
      <div className="tv-app">
        <header className="topbar">
          <div className="brand">BaseMyTV</div>
          <div style={{ display: 'flex', gap: '3vw', alignItems: 'flex-start' }}>
            <WeatherChip lat={lat} lon={lon} city={city} />
            <Clock />
          </div>
        </header>

        <Hero pick={hero} />

        <AppShelf inputs={inputs} />

        <footer className="topbar" style={{ height: 'auto', fontSize: '0.9rem', color: '#555' }}>
          <span>{zone || 'webOS'}</span>
          <span>D-pad / Magic Remote · OK selects · Back exits</span>
        </footer>
      </div>
    </FocusProvider>
  );
}
