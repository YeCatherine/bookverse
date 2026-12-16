'use client';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Select } from '@forma/ui';
import {
  DEFAULT_READER_SETTINGS,
  parseReaderSettings,
  READER_OPTIONS,
  READER_SETTINGS_KEY,
  readerCss,
  type ReaderSettingKey,
  type ReaderSettings,
} from '@/lib/reader-settings';
import {
  anchorAt,
  scrollDeltaFor,
  type ReadingAnchor,
} from '@/lib/reading-anchor';

const LABELS: Record<ReaderSettingKey, string> = {
  font: 'Font',
  size: 'Text size',
  lineHeight: 'Line spacing',
  width: 'Page width',
  theme: 'Theme',
};

/**
 * A chapter with reading controls. Settings are kept on this device. The
 * reader's place (the paragraph under the toolbar, and how far into it)
 * is held while text reflows: after a settings change, a window resize or
 * zoom, the page scrolls so that spot is under the toolbar again.
 */
export function Reader({
  heading,
  paragraphs,
  children,
  startAt = null,
  onPlaceChange,
  notice,
  actions,
  renderParagraph,
}: {
  heading: string;
  paragraphs: string[];
  children?: React.ReactNode;
  /** Scrolls here when it is given or changes (a saved or linked place). */
  startAt?: ReadingAnchor | null;
  /** Every place the reader settles on while scrolling. */
  onPlaceChange?: (anchor: ReadingAnchor) => void;
  /** Shown under the toolbar, inside the sticky bar. */
  notice?: React.ReactNode;
  /** More toolbar controls, before "Reading settings". */
  actions?: React.ReactNode;
  /** A paragraph's content (for highlights); its text by default. */
  renderParagraph?: (text: string, index: number) => React.ReactNode;
}) {
  const [settings, setSettings] = useState<ReaderSettings>(
    DEFAULT_READER_SETTINGS,
  );
  const [open, setOpen] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const anchor = useRef<ReadingAnchor | null>(null);
  const onPlace = useRef(onPlaceChange);
  onPlace.current = onPlaceChange;

  const line = () => barRef.current?.getBoundingClientRect().bottom ?? 0;
  const boxes = () =>
    Array.from(textRef.current?.children ?? [], (block) => {
      const { top, height } = block.getBoundingClientRect();
      return { top, height };
    });

  // The text's size when the place was last taken or kept. If it differs
  // now, the text has reflowed and the place must be restored, not read:
  // the scroll events a resize fires come before the ResizeObserver.
  const measured = useRef('');
  const size = () => {
    const box = textRef.current?.getBoundingClientRect();
    return box ? `${box.width}x${box.height}` : '';
  };

  const capture = useCallback(() => {
    const now = size();
    if (measured.current && measured.current !== now) return;
    measured.current = now;
    anchor.current = anchorAt(boxes(), line());
    if (anchor.current) onPlace.current?.(anchor.current);
  }, []);

  const restore = useCallback(() => {
    // Scrolling can move the line itself: the toolbar only sticks once the
    // site header is scrolled away. So measure again until it holds.
    for (let pass = 0; anchor.current && pass < 3; pass++) {
      const delta = scrollDeltaFor(boxes(), anchor.current, line());
      if (Math.abs(delta) < 1) break;
      window.scrollBy({ top: delta, behavior: 'instant' });
    }
    measured.current = size();
  }, []);

  // Stored settings load after the first paint (storage is client-only).
  useEffect(() => {
    try {
      setSettings(
        parseReaderSettings(window.localStorage.getItem(READER_SETTINGS_KEY)),
      );
    } catch {
      // Storage blocked: keep the defaults.
    }
  }, []);

  // A place to open at: kept like any other place from then on, so the
  // settings loading or the window changing size does not lose it.
  const startIndex = startAt?.index;
  const startFraction = startAt?.fraction;
  useEffect(() => {
    if (startIndex === undefined || startFraction === undefined) return;
    anchor.current = { index: startIndex, fraction: startFraction };
    restore();
  }, [startIndex, startFraction, restore]);

  // Track the place as the reader scrolls.
  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(capture);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
    };
  }, [capture]);

  // Any reflow of the text (a setting, window width, zoom, fonts loading)
  // keeps it. ResizeObserver runs after layout and before paint, so the
  // reader never sees the text jump.
  useEffect(() => {
    const text = textRef.current;
    if (!text || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => restore());
    observer.observe(text);
    return () => observer.disconnect();
  }, [restore]);

  const change = (key: ReaderSettingKey, value: string) => {
    capture();
    const next = parseReaderSettings(
      JSON.stringify({ ...settings, [key]: value }),
    );
    setSettings(next);
    try {
      window.localStorage.setItem(READER_SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // Not saved for next time, but still applied now.
    }
  };

  const theme = readerCss(settings, 'theme');

  return (
    <div
      data-forma-brand="bookverse"
      data-forma-theme={theme || undefined}
      data-testid="reader"
      className="min-h-screen bg-forma-canvas text-forma-text"
    >
      <div
        ref={barRef}
        className="sticky top-0 z-10 border-b border-forma-border bg-forma-surface"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && open) {
            setOpen(false);
            barRef.current
              ?.querySelector<HTMLButtonElement>(
                '[aria-controls="reader-settings"]',
              )
              ?.focus();
          }
        }}
      >
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-end gap-x-2 px-4 py-1">
          {actions}
          <Button
            variant="ghost"
            aria-expanded={open}
            aria-controls="reader-settings"
            onPress={() => setOpen(!open)}
          >
            Reading settings
          </Button>
        </div>
        {notice}
        <section
          id="reader-settings"
          aria-label="Reading settings"
          hidden={!open}
          className="absolute inset-x-0 top-full border-b border-forma-border bg-forma-surface shadow-md"
        >
          <div className="mx-auto grid max-w-5xl gap-4 px-4 py-4 sm:grid-cols-3 lg:grid-cols-5">
            {(Object.keys(READER_OPTIONS) as ReaderSettingKey[]).map((key) => (
              <Select
                key={key}
                label={LABELS[key]}
                name={key}
                value={settings[key]}
                options={READER_OPTIONS[key].map(({ value, label }) => ({
                  value,
                  label,
                }))}
                onValueChange={(value) => change(key, value)}
              />
            ))}
          </div>
        </section>
      </div>
      <article
        className="mx-auto px-4 py-8"
        style={{
          // The reader keeps its own place; the browser's guess would fight it.
          overflowAnchor: 'none',
          maxWidth: readerCss(settings, 'width'),
          fontFamily: readerCss(settings, 'font'),
        }}
      >
        <h1 className="font-heading text-4xl">{heading}</h1>
        <div
          ref={textRef}
          data-testid="reader-text"
          className="mt-6"
          style={{
            fontSize: readerCss(settings, 'size'),
            lineHeight: readerCss(settings, 'lineHeight'),
          }}
        >
          {paragraphs.map((paragraph, i) => (
            <p key={i} id={`p${i + 1}`} className="mb-[1em]">
              {renderParagraph ? renderParagraph(paragraph, i) : paragraph}
            </p>
          ))}
        </div>
        {children}
      </article>
    </div>
  );
}
