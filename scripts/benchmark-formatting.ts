import { performance } from 'node:perf_hooks';
import { getAsiaKolkataYMD, formatUtcToAsiaKolkata } from '../src/utils/metaTimestampUtils';
import { formatDate } from '../src/utils/formatUtils';
const dates = Array.from({ length: 2000 }, (_, i) => new Date(Date.UTC(2026, 9, 1, 0, i)));
function measure(format: (date: Date) => unknown) {
  dates.slice(0, 10).forEach(format);
  const samples = Array.from({ length: 5 }, () => {
    const start = performance.now();
    dates.forEach(format);
    return performance.now() - start;
  }).sort((a, b) => a - b);
  return Number(samples[2].toFixed(3));
}
console.log(JSON.stringify({ node: process.version, workload: '2000 distinct dates, median of 5 runs (ms)',
  istDay: measure(getAsiaKolkataYMD), istFull: measure(formatUtcToAsiaKolkata), displayDate: measure(formatDate)
}, null, 2));
