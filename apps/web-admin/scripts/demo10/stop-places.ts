/**
 * B239d one-time fixture step (needs network, never run by tests or the demo):
 * 1. cuts any route longer than 25 km at 25 km (the brief asks for 10-25 km routes);
 * 2. names each simulated stop with the road OpenStreetMap has there, via the public OSRM "nearest" service.
 * Only the stop's coordinate is sent, one request every 1.2 s, generic User-Agent. Writes src/lib/demo10/teamRoutes.json.
 * Run from apps/web-admin: npx tsx scripts/demo10/stop-places.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { buildDemoTeam } from '../../src/lib/demo10/team';

const FILE = 'src/lib/demo10/teamRoutes.json'; // run from apps/web-admin
const MAX_KM = 25;
const fixture = JSON.parse(readFileSync(FILE, 'utf8'));

const meters = (a: number[], b: number[]) => {
  const rad = Math.PI / 180, dLat = (b[0] - a[0]) * rad, dLng = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
};

for (const person of fixture.people) {
  let total = 0;
  for (let i = 1; i < person.path.length; i++) {
    const leg = meters(person.path[i - 1], person.path[i]);
    if (total + leg > MAX_KM * 1000) { person.path = person.path.slice(0, i); break; }
    total += leg;
  }
  person.km = Math.round(total / 10) / 100;
}

const team = buildDemoTeam(Date.UTC(2026, 0, 5, 1, 0, 0));
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
async function main() {
for (const [index, person] of team.entries()) {
  const names: string[] = [];
  for (const stop of person.truth.stops) {
    const inside = person.samples.filter((s) => s.point.t >= stop.from && s.point.t < stop.from + stop.ms);
    const lat = inside.reduce((sum, s) => sum + s.point.lat, 0) / inside.length;
    const lng = inside.reduce((sum, s) => sum + s.point.lng, 0) / inside.length;
    const response = await fetch(`https://router.project-osrm.org/nearest/v1/driving/${lng.toFixed(5)},${lat.toFixed(5)}?number=1`, { headers: { 'User-Agent': 'demo-route-fixture/1.0' } });
    if (!response.ok) throw new Error(`OSRM nearest ${response.status}`);
    const road = ((await response.json()).waypoints?.[0]?.name || '').trim();
    names.push(`${road || 'Đường không tên'} (${person.from} – ${person.to})`);
    console.log(person.id, lat.toFixed(5), lng.toFixed(5), road);
    await sleep(1200);
  }
  fixture.people[index].stops = names;
}

const head = JSON.stringify({ note: fixture.note, source: fixture.source, license: fixture.license }).slice(0, -1);
writeFileSync(FILE, `${head},"people":[\n${fixture.people.map((p: unknown) => JSON.stringify(p)).join(',\n')}\n]}\n`);
}
main().catch((error) => { console.error(error); process.exit(1); });
