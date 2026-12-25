/* TMDB trending picks. Needs a free API key — put it in config.properties
 * (tmdb_key=...) and packaging bakes it into the build. Without a key the app
 * still works; these helpers just return null. */

export interface Pick {
  id: number;
  title: string;
  poster: string; // w342 path or ''
  year: string;
  rating: number;
  overview: string;
}

declare global {
  interface Window {
    CONFIG?: { tmdbKey?: string; tmdbRegion?: string };
  }
}

function apiKey(): string {
  return (typeof window !== 'undefined' && window.CONFIG?.tmdbKey) || '';
}

export function hasTMDB(): boolean {
  return apiKey().length > 0;
}

export async function trendingMovies(page = 1): Promise<Pick[]> {
  const key = apiKey();
  if (!key) return [];
  try {
    const res = await fetch(
      'https://api.themoviedb.org/3/trending/movie/week?page=' + page + '&api_key=' + key
    );
    if (!res.ok) return [];
    const j = await res.json();
    return (j.results || []).slice(0, 20).map(mapPick);
  } catch {
    return [];
  }
}

export async function trendingShows(page = 1): Promise<Pick[]> {
  const key = apiKey();
  if (!key) return [];
  try {
    const res = await fetch(
      'https://api.themoviedb.org/3/trending/tv/week?page=' + page + '&api_key=' + key
    );
    if (!res.ok) return [];
    const j = await res.json();
    return (j.results || []).slice(0, 20).map(mapPick);
  } catch {
    return [];
  }
}

function mapPick(r: any): Pick {
  return {
    id: r.id,
    title: r.title || r.name || '',
    poster: r.poster_path ? 'https://image.tmdb.org/t/p/w342' + r.poster_path : '',
    year: (r.release_date || r.first_air_date || '').slice(0, 4),
    rating: Math.round((r.vote_average || 0) * 10) / 10,
    overview: r.overview || '',
  };
}
