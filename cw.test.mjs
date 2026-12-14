import assert from 'node:assert/strict';
import test from 'node:test';
import { parseDuration, jiraStarted } from './cw.mjs';

test('parseDuration', () => {
  assert.equal(parseDuration('1h30m'), '1h 30m');
  assert.equal(parseDuration('1.5h'), '1.5h');
  assert.equal(parseDuration('2h 15m'), '2h 15m');
  assert.equal(parseDuration('90'), null);
  assert.equal(parseDuration('1h foo'), null);
  assert.equal(parseDuration(''), null);
});

test('jiraStarted', () => {
  assert.match(jiraStarted('2026-12-14'), /^2026-12-14T09:00:00\.000[+-]\d{4}$/);
  assert.match(jiraStarted(), /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.000[+-]\d{4}$/);
  assert.match(jiraStarted('2026-12-14', '13:30'), /^2026-12-14T13:30:00/);
  assert.match(jiraStarted(undefined, '08:15'), /T08:15:00/);
  assert.equal(jiraStarted('2026-12-14', '8:30'), null);
  assert.equal(jiraStarted('2026-12-14', '25:00'), null);
  assert.equal(jiraStarted('14-12-2026'), null);
  assert.equal(jiraStarted('2026-13-40'), null);
});
