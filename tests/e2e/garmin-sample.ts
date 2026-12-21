// Made-up Garmin data for the last 12 weeks, in the shape the sync job sends. Dates are relative to now, so the
// 30-day recovery charts always have data. Fixed numbers only: no randomness, so runs repeat exactly.

const DAY_MS = 86_400_000;
const WEEKS = 12;

function dateKey(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * DAY_MS).toISOString().slice(0, 10);
}

function run(daysAgo: number, index: number) {
  const durationSec = 2400 + (index % 3) * 600;
  const speedMps = 3.2 + index * 0.01;
  const hr = 142 - Math.round(index / 4);
  const lap = (hrBpm: number) => ({ totalTimerTime: 600, totalDistance: speedMps * 600, avgHeartRate: hrBpm });
  const laps = Array.from({ length: durationSec / 600 }, (_, i) => lap(hr + (i >= durationSec / 1200 ? 3 + (index % 4) : 0)));
  return {
    summary: {
      activityId: 700000 + index,
      activityType: { typeKey: "running" },
      startTimeGMT: `${dateKey(daysAgo)} 05:30:00`,
      duration: durationSec,
      distance: speedMps * durationSec,
      averageHR: hr + 2,
      hrTimeInZone_1: 300,
      hrTimeInZone_2: durationSec - 300 - (index % 5 === 0 ? 900 : 120),
      hrTimeInZone_3: index % 5 === 0 ? 600 : 120,
      hrTimeInZone_4: index % 5 === 0 ? 300 : 0,
      hrTimeInZone_5: 0,
    },
    laps,
  };
}

function swim(daysAgo: number, index: number) {
  return {
    summary: {
      activityId: 800000 + index,
      activityType: { typeKey: "lap_swimming" },
      startTimeGMT: `${dateKey(daysAgo)} 17:00:00`,
      duration: 1800,
      distance: 1000 + index * 50,
      averageHR: 128,
    },
    laps: [
      { totalTimerTime: 1500, totalDistance: 900 + index * 50, swimStroke: "freestyle" },
      { totalTimerTime: 300, totalDistance: 100, swimStroke: index % 2 === 0 ? "drill" : "freestyle" },
    ],
  };
}

export function garminSample() {
  const days = Array.from({ length: 60 }, (_, i) => 59 - i);
  const activities = [];
  for (let week = 0; week < WEEKS; week++) {
    const base = (WEEKS - week) * 7;
    activities.push(run(base - 1, week * 3), run(base - 3, week * 3 + 1), run(base - 5, week * 3 + 2), swim(base - 4, week));
  }
  return {
    dailySummaries: days.map((d) => ({ calendarDate: dateKey(d), heartRate: { restingValue: 48 + (d % 4 === 0 ? 2 : 0) } })),
    sleep: days.map((d) => ({ calendarDate: dateKey(d), sleepTimeSeconds: 26000 + (d % 3) * 1200 })),
    // HRV dips under the band for the last few days, so the warning shows.
    hrv: days.map((d) => ({ calendarDate: dateKey(d), lastNightAvg: d < 4 ? 50 : 62 + (d % 5) })),
    activities,
  };
}
