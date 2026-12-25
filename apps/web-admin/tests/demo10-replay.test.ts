import assert from "node:assert/strict";
import { buildDemoTeam, type TeamSample } from "../src/lib/demo10/team";
import fixture from "../src/lib/demo10/teamRoutes.json";

// B239d: the 10-person simulated team (lib/demo10) is repeatable, rides real roads at believable speeds, stops as the
// scenario says, and never jumps except across the two deliberate lost-signal stretches.
let passed = 0;
const test = (name: string, fn: () => void) => { fn(); passed++; console.log(`PASS: ${name}`); };

const START = Date.UTC(2026, 0, 5, 1, 0, 0); // 08:00 Vietnam time
const team = buildDemoTeam(START);
const kmh = (s: TeamSample) => (s.point.speed ?? 0) * 3.6;
const meters = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
};
const toRoad = (p: { lat: number; lng: number }, path: number[][]) => {
  // Shortest distance (m) from a point to the polyline, on a local flat projection (fine at a few km).
  const kx = 111320 * Math.cos(p.lat * Math.PI / 180), ky = 110540;
  let best = Infinity;
  for (let i = 1; i < path.length; i++) {
    const ax = (path[i - 1][1] - p.lng) * kx, ay = (path[i - 1][0] - p.lat) * ky, bx = (path[i][1] - p.lng) * kx, by = (path[i][0] - p.lat) * ky;
    const dx = bx - ax, dy = by - ay, k = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(ax + k * dx, ay + k * dy));
  }
  return best;
};

test("same start gives the same team, byte for byte", () => {
  assert.equal(JSON.stringify(buildDemoTeam(START)), JSON.stringify(team));
  assert.notEqual(JSON.stringify(buildDemoTeam(START + 1000)), JSON.stringify(team));
});

test("10 made-up people over the 8 southern provinces, two provinces hold two people in different places", () => {
  assert.deepEqual(team.map((p) => p.name), Array.from({ length: 10 }, (_, i) => `NV Demo ${String(i + 1).padStart(2, "0")}`));
  const provinces = ["TP.HCM", "Đồng Nai", "Tây Ninh", "Cần Thơ", "An Giang", "Cà Mau", "Đồng Tháp", "Vĩnh Long"];
  assert.deepEqual([...new Set(team.map((p) => p.province))].sort(), [...provinces].sort());
  for (const province of ["TP.HCM", "An Giang"]) {
    const here = team.filter((p) => p.province === province);
    assert.equal(here.length, 2, province);
    assert.notEqual(here[0].from, here[1].from, province);
  }
  assert.match(fixture.license, /OpenStreetMap contributors, ODbL/);
});

test("every route is 10-25 km of real road and nobody rides past its end", () => {
  for (const [i, person] of fixture.people.entries()) {
    let length = 0;
    for (let k = 1; k < person.path.length; k++) length += meters({ lat: person.path[k - 1][0], lng: person.path[k - 1][1] }, { lat: person.path[k][0], lng: person.path[k][1] });
    assert.ok(person.km >= 10 && person.km <= 25, `${person.id} ${person.km} km`);
    assert.ok(Math.abs(length / 1000 - person.km) < 0.05, `${person.id} km field matches path`);
    assert.ok(team[i].truth.km < person.km - 0.5, `${person.id} rides ${team[i].truth.km.toFixed(1)} of ${person.km} km`);
  }
});

test("every point lies on the road (GPS noise only) and one point arrives every 5 s while there is signal", () => {
  for (const [i, person] of team.entries()) {
    const worst = Math.max(...person.samples.map((s) => toRoad(s.point, fixture.people[i].path)));
    assert.ok(worst < 12, `${person.id} strays ${worst.toFixed(1)} m from the road`);
    const gaps = person.samples.slice(1).map((s, k) => s.point.t - person.samples[k].point.t);
    assert.ok(gaps.filter((g) => g !== 5000).length <= 1, `${person.id} rhythm`);
    for (const s of person.samples) {
      assert.ok(s.point.accuracy! > 0 && s.point.accuracy! <= 15 && s.point.heading! >= 0 && s.point.heading! < 360);
      assert.equal(s.point.t, START + s.at);
    }
  }
});

test("speed: never above 60 km/h, and riding means 20-60 km/h apart from speeding up and braking", () => {
  for (const person of team) {
    const riding = person.samples.filter((s) => kmh(s) > 3.6);
    assert.ok(Math.max(...person.samples.map(kmh)) <= 60 + 1e-9, person.id); // 60 / 3.6 * 3.6 is not exactly 60
    const inBand = riding.filter((s) => kmh(s) >= 20).length / riding.length;
    assert.ok(inBand > 0.9, `${person.id} ${(inBand * 100).toFixed(0)} of riding points at 20-60 km/h`);
  }
});

test("stops: 2-3 per person, 3-10 minutes, found again from the points, GPS jitter stays within 10 m, named from OSM", () => {
  for (const [i, person] of team.entries()) {
    const stops = person.truth.stops;
    assert.ok(stops.length >= 2 && stops.length <= 3, `${person.id} has ${stops.length} stops`);
    // Runs of points slower than 1 m/s lasting at least 3 minutes are exactly the scenario's stops.
    const runs: { from: number; to: number }[] = [];
    for (const s of person.samples) {
      const slow = (s.point.speed ?? 0) < 1, last = runs[runs.length - 1];
      if (slow && last && s.point.t - last.to <= 5000) last.to = s.point.t;
      else if (slow) runs.push({ from: s.point.t, to: s.point.t });
    }
    const long = runs.filter((r) => r.to - r.from >= 3 * 60000 - 5000);
    assert.equal(long.length, stops.length, person.id);
    for (const [k, stop] of stops.entries()) {
      assert.ok(stop.ms >= 3 * 60000 && stop.ms <= 10 * 60000, `${person.id} stop ${k}`);
      assert.ok(Math.abs(long[k].from - stop.from) <= 15000, `${person.id} stop ${k} starts at the scenario time`);
      const inside = person.samples.filter((s) => s.point.t >= stop.from + 10000 && s.point.t < stop.from + stop.ms);
      const centre = { lat: inside.reduce((a, s) => a + s.point.lat, 0) / inside.length, lng: inside.reduce((a, s) => a + s.point.lng, 0) / inside.length };
      assert.ok(Math.max(...inside.map((s) => meters(s.point, centre))) < 10, `${person.id} stop ${k} jitter`);
      assert.equal(stop.place, fixture.people[i].stops[k]);
      assert.match(stop.place, /\(.+ – .+\)$/);
    }
  }
});

test("no impossible jump: consecutive points imply under 70 km/h, except the two deliberate lost-signal stretches", () => {
  const lost = team.filter((p) => p.truth.lostMs > 0).map((p) => p.id);
  assert.deepEqual(lost, ["demo-03", "demo-08"]);
  for (const person of team) {
    const steps = person.samples.slice(1).map((s, k) => ({ gap: s.point.t - person.samples[k].point.t, jump: meters(person.samples[k].point, s.point) }));
    for (const { gap, jump } of steps.filter((x) => x.gap <= 5000)) assert.ok(jump / (gap / 1000) * 3.6 < 70, `${person.id} jump ${jump.toFixed(0)} m`);
    const gaps = steps.filter((x) => x.gap > 60000);
    if (person.truth.lostMs === 0) { assert.equal(gaps.length, 0, person.id); continue; }
    assert.equal(gaps.length, 1, person.id);
    assert.ok(Math.abs(gaps[0].gap - person.truth.lostMs) <= 5000, `${person.id} silent for the lost stretch`);
    assert.ok(gaps[0].jump > 1000, `${person.id} reappears far along the road (${gaps[0].jump.toFixed(0)} m)`);
    assert.ok(gaps[0].jump / (gaps[0].gap / 1000) * 3.6 < 70, `${person.id} the far point is still reachable`);
  }
});

test("truth adds up: stops and the lost stretch fit inside the trip, trip lasts 25-45 minutes", () => {
  for (const person of team) {
    const stopped = person.truth.stops.reduce((a, s) => a + s.ms, 0);
    assert.ok(stopped + person.truth.lostMs < person.truth.totalMs, person.id);
    assert.ok(person.truth.totalMs >= 25 * 60000 && person.truth.totalMs <= 45 * 60000, `${person.id} trip ${(person.truth.totalMs / 60000).toFixed(0)} min`);
  }
});

console.log(`\n${passed} passed`);
