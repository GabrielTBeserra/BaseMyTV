import { useEffect, useState } from 'react';
import { fetchWeather, weatherLabel, type Weather } from '../data/weather';
import { tvZone } from '../tv/webos';

/* Live clock + weather chip for the top bar. */

export function Clock({ showSeconds = false }: { showSeconds?: boolean }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), showSeconds ? 1000 : 30000);
    return () => clearInterval(t);
  }, [showSeconds]);
  const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', ...(showSeconds ? { second: '2-digit' } : {}) });
  const date = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  return (
    <div className="clock">
      <div className="clock-time">{time}</div>
      <div className="clock-date">{date}</div>
    </div>
  );
}

export function WeatherChip({ lat, lon, city }: { lat?: number; lon?: number; city?: string }) {
  const [w, setW] = useState<Weather | null>(null);
  useEffect(() => {
    if (lat === undefined || lon === undefined) return;
    let alive = true;
    fetchWeather(lat, lon).then((r) => alive && setW(r));
    const t = setInterval(() => fetchWeather(lat, lon).then((r) => alive && setW(r)), 10 * 60 * 1000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [lat, lon]);
  if (!w) return null;
  const { label, icon } = weatherLabel(w.code, w.isDay);
  return (
    <div className="weather">
      <span className="weather-icon">{icon}</span>
      <span className="weather-temp">{w.temp}°</span>
      <span className="weather-label">
        {city ? city + ' · ' : ''}
        {label}
      </span>
    </div>
  );
}

export { tvZone };
