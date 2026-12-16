import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  movedMessage,
  moveItem,
} from '../../../../apps/frontend/src/lib/reorder.ts';

test('moveItem moves one entry and keeps the rest in order', () => {
  const items = ['a', 'b', 'c', 'd'];
  assert.deepEqual(moveItem(items, 0, 2), ['b', 'c', 'a', 'd']);
  assert.deepEqual(moveItem(items, 3, 0), ['d', 'a', 'b', 'c']);
  assert.deepEqual(moveItem(items, 1, 2), ['a', 'c', 'b', 'd']);
  assert.deepEqual(items, ['a', 'b', 'c', 'd'], 'input is not changed');
});

test('moveItem ignores moves past either end', () => {
  const items = ['a', 'b'];
  assert.deepEqual(moveItem(items, 0, -1), ['a', 'b']);
  assert.deepEqual(moveItem(items, 1, 2), ['a', 'b']);
  assert.deepEqual(moveItem(items, 5, 0), ['a', 'b']);
});

test('movedMessage counts from one', () => {
  assert.equal(
    movedMessage('Harbour Lights', 0, 3),
    'Moved “Harbour Lights” to position 1 of 3.'
  );
});
