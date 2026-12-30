import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Engine = require('../engine.js');

test('evaluateStop grades precision stops accurately with overspeed penalty', () => {
  assert.deepEqual(Engine.evaluateStop(0.2, 0), { grade: 'S', score: 1000 });
  assert.equal(Engine.evaluateStop(1.0, 0).grade, 'A');
  assert.equal(Engine.evaluateStop(3.0, 0).grade, 'B');
  assert.deepEqual(Engine.evaluateStop(35, 0), { grade: 'D', score: 0 });
  assert.ok(Engine.evaluateStop(0.2, 2.0).score < 1000);
});

test('braking stops train after travel and advances through stations', () => {
  const s = Engine.createInitialState();
  // Coast for 2 seconds so train travels past 20m, then apply full brake B3
  for (let i = 0; i < 120; i++) Engine.stepFixed(s);
  assert.ok(s.pos > 20);
  assert.equal(Engine.setNotch(s, -3), true);
  for (let i = 0; i < 600 && s.status === 'playing'; i++) Engine.stepFixed(s);
  assert.equal(s.status, 'stationResult');
  assert.equal(s.results.length, 1);

  assert.equal(Engine.advanceStation(s), true);
  assert.equal(s.stationIdx, 1);
  assert.equal(s.status, 'playing');
});
