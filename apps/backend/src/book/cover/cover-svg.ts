import { createHash } from 'crypto';

export interface CoverInput {
  title: string;
  author?: { firstName: string; lastName: string } | null;
}

/**
 * Background/ink pairs for generated covers. A placeholder palette: the
 * design-system tokens (B09) are expected to replace it. The ink has a
 * contrast of at least 7:1 on the background and at least 4.5:1 on the
 * accent the pattern is drawn in (cover-svg.spec.ts checks both).
 */
export const PALETTE: ReadonlyArray<{
  bg: string;
  accent: string;
  ink: string;
}> = [
  { bg: '#1F3A34', accent: '#3E6B5F', ink: '#F4EFE6' },
  { bg: '#3B2A40', accent: '#6A4C72', ink: '#F6EEF5' },
  { bg: '#2B3550', accent: '#4D5C87', ink: '#EEF1F8' },
  { bg: '#4A2E22', accent: '#7D513D', ink: '#F8EEE6' },
  { bg: '#F1E7D3', accent: '#D8C49E', ink: '#2A2118' },
  { bg: '#E4ECE4', accent: '#BCD0BC', ink: '#1B2A1E' },
];

const WIDTH = 400;
const HEIGHT = 600;

const TITLE_SIZE = 34;
/** Width available to the title: the cover minus 40px margins. */
const TITLE_BOX = WIDTH - 80;

/**
 * Rough width of a line in a bold serif, from per-letter widths in em.
 * Errs wide, so a line is squeezed rather than left to overflow.
 */
export function estimateWidth(line: string, fontSize: number): number {
  let em = 0;
  for (const ch of line) {
    if (/[WM@]/.test(ch)) em += 1.0;
    else if (/[mw]/.test(ch)) em += 0.85;
    else if (/[A-Z0-9]/.test(ch)) em += 0.75;
    else if (/[ijlt.,:;'!|]/.test(ch)) em += 0.35;
    else if (ch === ' ') em += 0.28;
    else em += 0.6;
  }
  return em * fontSize;
}

const AUTHOR_SIZE = 22;

/** Squeezes text that would overflow the text box; nothing otherwise. */
const fitToBox = (text: string, fontSize: number) =>
  estimateWidth(text, fontSize) > TITLE_BOX
    ? ` textLength="${TITLE_BOX}" lengthAdjust="spacingAndGlyphs"`
    : '';

const escapeXml = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** Splits a title into at most `maxLines` lines of `width` characters. */
export function wrapTitle(title: string, width = 12, maxLines = 5): string[] {
  const words = title
    .trim()
    .split(/\s+/)
    .flatMap((word) => word.match(new RegExp(`.{1,${width}}`, 'gu')) ?? []);
  const lines: string[] = [];
  for (const word of words) {
    const last = lines[lines.length - 1];
    if (last !== undefined && last.length + 1 + word.length <= width) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else {
      lines.push(word);
    }
  }
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = `${kept[maxLines - 1].slice(0, width - 1)}…`;
    return kept;
  }
  return lines;
}

/**
 * Draws a cover for a book from its title and author alone, so the same
 * book always gets the same bytes and no image files need storing. The
 * hash of the text picks the colours and the pattern.
 */
export function renderCoverSvg({ title, author }: CoverInput): string {
  const authorName = author ? `${author.firstName} ${author.lastName}` : '';
  const digest = createHash('sha256')
    .update(`${title}\u0000${authorName}`)
    .digest();
  const { bg, accent, ink } = PALETTE[digest[0] % PALETTE.length];

  // Concentric arcs whose count and centre come from the hash.
  const rings = 3 + (digest[1] % 4);
  const cx = 60 + (digest[2] % 280);
  const cy = 360 + (digest[3] % 160);
  const arcs = Array.from({ length: rings }, (_, i) => {
    const r = 40 + i * (24 + (digest[4 + i] % 16));
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${accent}" stroke-width="${
      6 + (digest[10 + i] % 10)
    }"/>`;
  }).join('');

  // 12 characters fit the 320px text box at 34px for ordinary words; a
  // line of wide letters is squeezed to the box instead of running out.
  const lines = wrapTitle(title);
  const titleText = lines
    .map((line, i) => {
      const fit =
        estimateWidth(line, TITLE_SIZE) > TITLE_BOX
          ? ` textLength="${TITLE_BOX}" lengthAdjust="spacingAndGlyphs"`
          : '';
      return `<tspan x="40" dy="${i === 0 ? 0 : 42}"${fit}>${escapeXml(
        line,
      )}</tspan>`;
    })
    .join('');
  const authorLine = authorName
    ? `<text x="40" y="${HEIGHT - 56}" fill="${ink}" ` +
      `font-family="Helvetica, Arial, sans-serif" font-size="${AUTHOR_SIZE}" ` +
      `letter-spacing="1"${fitToBox(authorName, AUTHOR_SIZE)}>` +
      `${escapeXml(authorName)}</text>`
    : '';
  const label = `Cover of ${title}${authorName ? ` by ${authorName}` : ''}`;

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}" role="img">` +
    `<title>${escapeXml(label)}</title>` +
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="${bg}"/>` +
    `<g opacity="0.55">${arcs}</g>` +
    `<rect x="24" y="24" width="${WIDTH - 48}" height="${
      HEIGHT - 48
    }" fill="none" stroke="${ink}" stroke-opacity="0.35" stroke-width="2"/>` +
    `<text x="40" y="110" fill="${ink}" font-family="Georgia, 'Times New Roman', serif" font-size="${TITLE_SIZE}" font-weight="700">${titleText}</text>` +
    authorLine +
    `</svg>`
  );
}

/** Strong ETag: a hash of the exact bytes served. */
export function coverEtag(svg: string): string {
  return `"${createHash('sha256')
    .update(svg)
    .digest('base64url')
    .slice(0, 27)}"`;
}
