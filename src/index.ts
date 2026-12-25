/* Public API of BaseMyTV — everything an app needs, one import. */

export { FocusProvider, Focusable, useFocusContext, IS_TV } from './tv/focus';
export {
  tvApps,
  tvLaunch,
  tvInputs,
  tvSettings,
  tvBack,
  tvZone,
  listApps,
  listInputs,
  launchApp,
  openSettings,
  TV_PLATFORM,
  TV_KEYS,
} from './tv/webos';
export type { TVApp, TVInput, TVLaunchParams } from './tv/webos';

export { prefs } from './state/prefs';
export { fetchWeather, weatherLabel } from './data/weather';
export type { Weather } from './data/weather';
export { trendingMovies, trendingShows, hasTMDB } from './data/trending';
export type { Pick } from './data/trending';

export { AppShelf } from './components/AppShelf';
export { Clock, WeatherChip } from './components/Chrome';
export { Hero, useHeroPick } from './components/Hero';
