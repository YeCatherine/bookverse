import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_READER_SETTINGS,
  parseReaderSettings,
  readerCss,
} from '../../../../apps/frontend/src/lib/reader-settings.ts';
import {
  anchorAt,
  scrollDeltaFor,
} from '../../../../apps/frontend/src/lib/reading-anchor.ts';

test('reader settings accept only known values', () => {
  assert.deepEqual(parseReaderSettings(null), DEFAULT_READER_SETTINGS);
  assert.deepEqual(parseReaderSettings('not json'), DEFAULT_READER_SETTINGS);
  assert.deepEqual(parseReaderSettings('[1]'), DEFAULT_READER_SETTINGS);
  const settings = parseReaderSettings(
    JSON.stringify({
      size: 'xl',
      theme: 'dark',
      width: '9999px; background: url(x)',
      font: 'comic',
      extra: true,
    })
  );
  assert.deepEqual(settings, {
    ...DEFAULT_READER_SETTINGS,
    size: 'xl',
    theme: 'dark',
  });
  assert.equal(readerCss(settings, 'size'), '1.75rem');
  assert.equal(readerCss(settings, 'width'), '42rem');
});

const boxes = [
  { top: 100, height: 50 },
  { top: 170, height: 100 },
  { top: 290, height: 40 },
];

test('anchorAt finds the block on the line and how far through it', () => {
  assert.equal(anchorAt(boxes, 99), null);
  assert.equal(anchorAt([], 0), null);
  assert.deepEqual(anchorAt(boxes, 100), { index: 0, fraction: 0 });
  assert.deepEqual(anchorAt(boxes, 125), { index: 0, fraction: 0.5 });
  // The gap after a block belongs to that block, capped at its end.
  assert.deepEqual(anchorAt(boxes, 160), { index: 0, fraction: 1 });
  assert.deepEqual(anchorAt(boxes, 195), { index: 1, fraction: 0.25 });
  assert.deepEqual(anchorAt(boxes, 900), { index: 2, fraction: 1 });
});

test('scrollDeltaFor puts the same spot back on the line after reflow', () => {
  const anchor = anchorAt(boxes, 195)!;
  // Larger text: block 1 now starts lower and is twice as tall.
  const reflowed = [
    { top: 100, height: 80 },
    { top: 400, height: 200 },
    { top: 640, height: 60 },
  ];
  assert.equal(scrollDeltaFor(reflowed, anchor, 195), 400 + 50 - 195);
  assert.equal(scrollDeltaFor([], anchor, 0), 0);
});
