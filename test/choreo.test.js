import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formation, DANCE_FLOOR } from '../src/render/choreo.ts';

const times = (to, dt = 0.1) => Array.from({ length: Math.round(to / dt) + 1 }, (_, i) => i * dt);
const dist = ([ax, ay], [bx, by]) => Math.hypot(ax - bx, (ay - by) * 3); // depth reads shorter on screen
const meanMove = (a, b) => a.reduce((s, p, i) => s + dist(p, b[i]), 0) / a.length;

test('every dancer gets a place, however many there are', () => {
  for (const [dance, n] of [['solo', 1], ['duo', 2], ['longways', 4], ['longways', 7], ['longways', 12], ['flowers', 6]]) {
    assert.equal(formation(dance, n, 3).length, n, `${dance} ${n}`);
  }
});

test('a group dance moves through different figures, not just in place', () => {
  const at = t => formation('longways', 8, t);
  // The lines at the start, the ring, the couples turning: far apart from each other.
  assert.ok(meanMove(at(1), at(6.5)) > 25, 'lines → ring');
  assert.ok(meanMove(at(6.5), at(11.5)) > 15, 'ring → couples');
});

test('the ring is a ring', () => {
  const ring = formation('longways', 8, 6.5);
  const [cx, cy] = [DANCE_FLOOR.cx, DANCE_FLOOR.cy];
  const r = ring.map(([x, y]) => Math.hypot((x - cx) / DANCE_FLOOR.rx, (y - cy) / DANCE_FLOOR.ry));
  for (const v of r) assert.ok(Math.abs(v - r[0]) < 0.05, `radii ${r.map(x => x.toFixed(2))}`);
});

test('a duo changes sides with each other', () => {
  const [a0, b0] = formation('duo', 2, 0.5);
  const swapped = times(14).some(t => { const [a, b] = formation('duo', 2, t); return Math.sign(a[0] - b[0]) !== Math.sign(a0[0] - b0[0]); });
  assert.ok(swapped);
});

test('dancers stay on the floor and never jump', () => {
  for (const [dance, n] of [['solo', 1], ['duo', 2], ['longways', 6], ['longways', 12], ['flowers', 6]]) {
    let prev = formation(dance, n, 0);
    for (const t of times(30, 0.05)) {
      const now = formation(dance, n, t);
      for (const [x, y] of now) {
        assert.ok(x >= DANCE_FLOOR.x0 && x <= DANCE_FLOOR.x1, `${dance} x ${x} at ${t}`);
        assert.ok(y >= DANCE_FLOOR.y0 && y <= DANCE_FLOOR.y1, `${dance} y ${y} at ${t}`);
      }
      now.forEach((p, i) => assert.ok(dist(p, prev[i]) < 4, `${dance} #${i} jumps at ${t.toFixed(2)}`));
      prev = now;
    }
  }
});

test('nobody walks through anybody in a group dance', () => {
  for (const t of times(16, 0.25)) {
    const ps = formation('longways', 8, t);
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      assert.ok(dist(ps[i], ps[j]) > 5, `#${i} and #${j} collide at ${t}`);
    }
  }
});

test('the flower girls end in an arc at the feet of the chair', () => {
  const end = formation('flowers', 6, 13.5);
  for (const [x, y] of end) {
    assert.ok(Math.abs(x - 128) <= 34, `x ${x}`);
    assert.ok(y >= 136 && y <= 146, `y ${y}`);
  }
  assert.ok(meanMove(formation('flowers', 6, 2), formation('flowers', 6, 7)) > 8, 'the ring opens and closes');
});
