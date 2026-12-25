/* Open-Meteo: free weather, no API key, works from file:// on the TV. */

export interface Weather {
  temp: number;
  feels: number;
  code: number; // WMO weather code
  isDay: boolean;
  wind: number;
  humidity: number;
}

export async function fetchWeather(lat: number, lon: number): Promise<Weather | null> {
  try {
    const url =
      'https://api.open-meteo.com/v1/forecast?latitude=' +
      lat +
      '&longitude=' +
      lon +
      '&current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m,relative_humidity_2m' +
      '&timezone=auto';
    const res = await fetch(url);
    if (!res.ok) return null;
    const j = await res.json();
    const c = j.current;
    if (!c) return null;
    return {
      temp: Math.round(c.temperature_2m),
      feels: Math.round(c.apparent_temperature),
      code: c.weather_code,
      isDay: c.is_day === 1,
      wind: Math.round(c.wind_speed_10m),
      humidity: c.relative_humidity_2m,
    };
  } catch {
    return null;
  }
}

/** WMO code → short label + icon glyph (no emoji: TV fonts vary). */
export function weatherLabel(code: number, isDay: boolean): { label: string; icon: string } {
  if (code === 0) return { label: 'Clear', icon: isDay ? '☀' : '☾' };
  if (code <= 2) return { label: 'Partly cloudy', icon: isDay ? '⛅' : '☁' };
  if (code === 3) return { label: 'Overcast', icon: '☁' };
  if (code <= 48) return { label: 'Fog', icon: '≋' };
  if (code <= 57) return { label: 'Drizzle', icon: '☂' };
  if (code <= 67) return { label: 'Rain', icon: '☂' };
  if (code <= 77) return { label: 'Snow', icon: '❄' };
  if (code <= 82) return { label: 'Showers', icon: '☂' };
  if (code <= 86) return { label: 'Snow showers', icon: '❄' };
  return { label: 'Thunderstorm', icon: '⚡' };
}
