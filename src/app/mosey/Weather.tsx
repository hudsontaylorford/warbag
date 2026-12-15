"use client";

import { Suspense, use } from "react";

/** Day -> "Snow · 41° / 29°", for days with a forecast. Members only; never rejects. */
export type WeatherByDay = Promise<Record<string, string>>;

function Line({ weather, day }: { weather: WeatherByDay; day: string }) {
  const line = use(weather)[day];
  return line ? <span className="text-sm break-words text-soft">{line}</span> : null;
}

/** One quiet line on a day card. Shows nothing until (or unless) the forecast is back. */
export function DayWeather({ weather, day }: { weather: WeatherByDay; day: string }) {
  return (
    <Suspense fallback={null}>
      <Line weather={weather} day={day} />
    </Suspense>
  );
}

function Credit({ weather, hint }: { weather: WeatherByDay; hint: boolean }) {
  if (Object.keys(use(weather)).length === 0) return hint ? <p className="text-xs text-soft">Add an area to a day to see its weather.</p> : null;
  return (
    <p className="text-xs text-soft">
      Weather by{" "}
      <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline underline-offset-4">
        Open-Meteo.com
      </a>
    </p>
  );
}

/**
 * The credit under the Plan, only when some day shows weather. With `hint`
 * (organizers, no day has an area, some day is close enough to forecast) and
 * no weather at all, one quiet line on how to get it instead.
 */
export function WeatherCredit({ weather, hint = false }: { weather: WeatherByDay; hint?: boolean }) {
  return (
    <Suspense fallback={null}>
      <Credit weather={weather} hint={hint} />
    </Suspense>
  );
}
