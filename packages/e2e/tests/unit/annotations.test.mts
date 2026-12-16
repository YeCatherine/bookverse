import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  markSegments,
  resolveAnchor,
} from '../../../../apps/frontend/src/lib/annotations.ts';

const chapter = [
  'The river ran low that summer.',
  'Ada kept the lamp lit. The lamp was old.',
  'Nobody spoke of the lamp again, and the river rose.',
];

test('an anchor that still quotes its text is exact', () => {
  assert.deepEqual(
    resolveAnchor({ paragraph: 1, start: 4, end: 8, quote: 'kept' }, chapter),
    { kind: 'exact', paragraph: 1, start: 4, end: 8 }
  );
});

test('a quote that moved within its paragraph is found there, nearest first', () => {
  // "lamp" was at 13 (first) and the anchor said 30: the second one is nearer.
  assert.deepEqual(
    resolveAnchor({ paragraph: 1, start: 30, end: 34, quote: 'lamp' }, chapter),
    { kind: 'paragraph', paragraph: 1, start: 27, end: 31 }
  );
  assert.deepEqual(
    resolveAnchor({ paragraph: 1, start: 0, end: 4, quote: 'lamp' }, chapter),
    { kind: 'paragraph', paragraph: 1, start: 13, end: 17 }
  );
});

test('a quote that left its paragraph is found in the nearest other one', () => {
  assert.deepEqual(
    resolveAnchor(
      { paragraph: 1, start: 0, end: 9, quote: 'the river' },
      chapter
    ),
    // Paragraph 0 has "The river" (capital), paragraph 2 has "the river".
    { kind: 'chapter', paragraph: 2, start: 36, end: 45 }
  );
  // Equally near on both sides: the earlier paragraph wins.
  assert.deepEqual(
    resolveAnchor({ paragraph: 1, start: 0, end: 5, quote: 'river' }, chapter),
    { kind: 'chapter', paragraph: 0, start: 4, end: 9 }
  );
});

test('a paragraph index past the end of a shorter chapter still searches it', () => {
  assert.deepEqual(
    resolveAnchor({ paragraph: 9, start: 0, end: 6, quote: 'Nobody' }, chapter),
    { kind: 'chapter', paragraph: 2, start: 0, end: 6 }
  );
});

test('a quote that is gone is an orphan', () => {
  assert.deepEqual(
    resolveAnchor(
      { paragraph: 1, start: 0, end: 7, quote: 'lantern' },
      chapter
    ),
    { kind: 'orphan' }
  );
  assert.deepEqual(
    resolveAnchor({ paragraph: 0, start: 0, end: 0, quote: '' }, chapter),
    { kind: 'orphan' }
  );
});

test('marks split a paragraph into plain and highlighted pieces', () => {
  assert.deepEqual(markSegments('abcdefghij', []), [
    { text: 'abcdefghij', ids: [] },
  ]);
  assert.deepEqual(
    markSegments('abcdefghij', [
      { id: 1, start: 2, end: 5 },
      { id: 2, start: 4, end: 8 },
    ]),
    [
      { text: 'ab', ids: [] },
      { text: 'cd', ids: [1] },
      { text: 'e', ids: [1, 2] },
      { text: 'fgh', ids: [2] },
      { text: 'ij', ids: [] },
    ]
  );
  // Out-of-range and empty spans are clipped or ignored.
  assert.deepEqual(
    markSegments('abc', [
      { id: 3, start: 1, end: 99 },
      { id: 4, start: 2, end: 2 },
    ]),
    [
      { text: 'a', ids: [] },
      { text: 'bc', ids: [3] },
    ]
  );
});
