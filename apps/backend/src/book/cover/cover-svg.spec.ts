import { PALETTE, coverEtag, renderCoverSvg, wrapTitle } from './cover-svg';

/** WCAG 2 contrast ratio of two #RRGGBB colours. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const grove = {
  title: 'The Quiet Grove',
  author: { firstName: 'Elise', lastName: 'Rowan' },
};

describe('renderCoverSvg', () => {
  it('is deterministic: the same book always gives the same bytes', () => {
    expect(renderCoverSvg(grove)).toBe(renderCoverSvg({ ...grove }));
    expect(coverEtag(renderCoverSvg(grove))).toBe(
      coverEtag(renderCoverSvg(grove)),
    );
  });

  it('changes when the title or the author changes', () => {
    const base = renderCoverSvg(grove);
    expect(renderCoverSvg({ ...grove, title: 'The Cedar Letters' })).not.toBe(
      base,
    );
    expect(
      renderCoverSvg({
        ...grove,
        author: { firstName: 'Marin', lastName: 'Ellery' },
      }),
    ).not.toBe(base);
  });

  it('is a standalone SVG with an accessible title', () => {
    const svg = renderCoverSvg(grove);
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(
      true,
    );
    expect(svg).toContain('role="img"');
    expect(svg).toContain(
      '<title>Cover of The Quiet Grove by Elise Rowan</title>',
    );
    expect(svg).toContain('>Elise Rowan</text>');
    // No external resources, scripts or event handlers.
    expect(svg).not.toMatch(/href|<script|\son[a-z]+=|url\(/i);
  });

  it('escapes markup in the title and author name', () => {
    const svg = renderCoverSvg({
      title: '<script>alert("x")</script> & Co',
      author: { firstName: 'Ann" onload="x', lastName: "O'Neil" },
    });
    expect(svg).not.toContain('<script>');
    expect(svg).not.toContain('" onload="');
    expect(svg).toContain('&lt;script&gt;');
    expect(svg).toContain('&amp; Co');
    expect(svg).toContain('O&#39;Neil');
  });

  it('works for a book without an author', () => {
    const svg = renderCoverSvg({ title: 'Untitled Draft', author: null });
    expect(svg).toContain('<title>Cover of Untitled Draft</title>');
    expect(svg).not.toContain('undefined');
    expect(svg).not.toContain('null');
  });
});

describe('title fitting', () => {
  it('leaves ordinary sample titles at their natural width', () => {
    const svg = renderCoverSvg({
      title: "The Lantern Keeper's Almanac",
      author: null,
    });
    expect(svg).not.toContain('textLength');
  });

  it('squeezes a line of wide letters into the text box', () => {
    const svg = renderCoverSvg({
      title: 'WWWWWWWWWWWW short',
      author: null,
    });
    expect(svg).toContain(
      '<tspan x="40" dy="0" textLength="320" lengthAdjust="spacingAndGlyphs">WWWWWWWWWWWW</tspan>',
    );
    expect(svg).toContain('<tspan x="40" dy="42">short</tspan>');
  });

  it('squeezes only an author name too long for the box', () => {
    const long = renderCoverSvg({
      title: 'Short',
      author: { firstName: 'Maximiliana-Wilhelmina', lastName: 'Montgomery' },
    });
    expect(long).toMatch(
      /textLength="320"[^>]*>Maximiliana-Wilhelmina Montgomery</,
    );
    expect(renderCoverSvg(grove)).not.toContain('textLength');
  });
});

describe('cover palette', () => {
  it.each(PALETTE.map((p) => [p.bg, p]))(
    'keeps text on %s readable',
    (_bg, { bg, accent, ink }) => {
      expect(contrast(ink, bg)).toBeGreaterThanOrEqual(7);
      expect(contrast(ink, accent)).toBeGreaterThanOrEqual(4.5);
    },
  );
});

describe('wrapTitle', () => {
  it('wraps on word boundaries', () => {
    expect(wrapTitle('A Map of Small Kindnesses', 14)).toEqual([
      'A Map of Small',
      'Kindnesses',
    ]);
  });

  it('caps the number of lines and marks the cut with an ellipsis', () => {
    const lines = wrapTitle(
      'One two three four five six seven eight nine ten eleven twelve',
      10,
      3,
    );
    expect(lines).toHaveLength(3);
    expect(lines[2].endsWith('…')).toBe(true);
  });

  it('splits a single word that is longer than a line', () => {
    expect(wrapTitle('Supercalifragilistic', 8)).toEqual([
      'Supercal',
      'ifragili',
      'stic',
    ]);
  });
});
