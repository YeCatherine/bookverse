import { describe, expect, it } from 'vitest';
import {
  CASE_SIZE,
  caseSize,
  columnsFor,
  slotFor,
  thicknessFor,
} from './shelf-layout';

describe('the bookcase layout', () => {
  it.each([360, 768, 1440])('fills whole shelves at %ipx', (width) => {
    expect(CASE_SIZE % columnsFor(width)).toBe(0);
  });

  it.each([3, 4, 6])('keeps every book inside a %i-column case', (columns) => {
    const { width, height } = caseSize(columns);
    const places = new Set<string>();
    for (let i = 0; i < CASE_SIZE; i++) {
      const { x, y } = slotFor(i, columns);
      expect(Math.abs(x) + 0.5).toBeLessThan(width / 2);
      expect(Math.abs(y) + 0.75).toBeLessThan(height / 2);
      places.add(`${x.toFixed(3)},${y.toFixed(3)}`);
    }
    expect(places.size).toBe(CASE_SIZE);
  });

  it('makes longer books thicker, within limits', () => {
    expect(thicknessFor(400)).toBeGreaterThan(thicknessFor(200));
    expect(thicknessFor(0)).toBe(0.12);
    expect(thicknessFor(Number.NaN)).toBe(0.12);
    expect(thicknessFor(100_000)).toBe(0.34);
  });
});
