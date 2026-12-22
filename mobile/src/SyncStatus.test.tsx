// @vitest-environment jsdom
import { act, createElement } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY } from './model';
import type { Refused, Saved } from './model';
import type { SyncState } from './store';

/**
 * No native renderer runs here, so the native pieces are DOM stand-ins that
 * keep the accessibility props. Like on iOS, Text and Button are one
 * accessible element each, and so is any View marked `accessible`: it is
 * announced as a single element and its children are not reachable.
 */
type Props = {
  children?: ReactNode;
  accessible?: boolean;
  accessibilityLabel?: string;
  accessibilityRole?: string;
  accessibilityLiveRegion?: string;
  onPress?: () => void;
};

const h = vi.hoisted(() => ({
  announce: vi.fn(),
  os: 'ios',
  dom: (tag: string, leaf: boolean) => (p: Props) =>
    createElement(
      tag,
      {
        'data-accessible': leaf || p.accessible ? 'true' : undefined,
        'data-label': p.accessibilityLabel,
        'data-role': p.accessibilityRole,
        'data-live': p.accessibilityLiveRegion,
        onClick: p.onPress,
      },
      p.children
    ),
  store: {} as {
    saved: Saved;
    sync: SyncState;
    syncNow: () => Promise<void>;
    dismiss: (id: string) => void;
  },
}));
vi.mock('react-native', () => ({
  AccessibilityInfo: { announceForAccessibility: h.announce },
  Platform: {
    get OS() {
      return h.os;
    },
  },
  StyleSheet: { create: <T,>(styles: T) => styles },
  View: h.dom('div', false),
}));
vi.mock('@forma/ui/native', () => ({
  FormaText: h.dom('span', true),
  Button: h.dom('button', true),
}));

vi.mock('./store', () => ({ useStore: () => h.store }));

import { SyncStatus } from './SyncStatus';

type Reachable = {
  name: string;
  role: string | null;
  live: string | null;
  node: Element;
};

/** What a screen reader can land on, in order. */
function reachable(node: Element): Reachable[] {
  if (node.getAttribute('data-accessible') === 'true')
    return [
      {
        name: node.getAttribute('data-label') ?? node.textContent ?? '',
        role: node.getAttribute('data-role'),
        live: node.getAttribute('data-live'),
        node,
      },
    ];
  return Array.from(node.children).flatMap(reachable);
}

const refused = (id: string, quote: string, note: string | null): Refused => ({
  id,
  status: 409,
  message: 'Too many highlights',
  op: {
    id: `op-${id}`,
    kind: 'annotate',
    bookId: 1,
    annotation: {
      clientId: `c-${id}`,
      chapter: 1,
      paragraph: 0,
      start: 0,
      end: quote.length,
      quote,
      note,
    },
  },
});

let root: Root | null = null;
const host = document.createElement('div');

function setStore(attention: Refused[], dismiss = vi.fn()) {
  h.store = {
    saved: { ...EMPTY, attention },
    sync: 'idle',
    syncNow: async () => undefined,
    dismiss,
  };
}

async function show(attention: Refused[], dismiss = vi.fn()) {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  setStore(attention, dismiss);
  root = createRoot(host);
  await act(async () => root!.render(createElement(SyncStatus)));
  return reachable(host);
}

/** Renders again with a new list, as the store would after a change. */
const rerender = (attention: Refused[]) => {
  setStore(attention);
  return act(async () => root!.render(createElement(SyncStatus)));
};

beforeEach(() => {
  h.announce.mockClear();
  h.os = 'ios';
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
});

describe('the needs-attention list', () => {
  it('reaches every refused change and its Dismiss button with a screen reader', async () => {
    const dismiss = vi.fn();
    const elements = await show(
      [refused('a', 'First quote', null), refused('b', 'Second quote', null)],
      dismiss
    );
    const buttons = elements.filter((e) => e.node.tagName === 'BUTTON');
    expect(buttons.map((b) => b.name)).toEqual([
      expect.stringContaining('Dismiss: Note "First quote"'),
      expect.stringContaining('Dismiss: Note "Second quote"'),
    ]);
    expect(elements.map((e) => e.name)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Note "First quote"'),
        expect.stringContaining('Note "Second quote"'),
      ])
    );
    act(() => (buttons[1].node as HTMLElement).click());
    expect(dismiss).toHaveBeenCalledWith('b');
  });

  it("shows the note's own text before Dismiss throws it away", async () => {
    const elements = await show([
      refused('a', 'First quote', 'Check this against chapter 3'),
      refused('b', 'Second quote', null),
    ]);
    const names = elements.map((e) => e.name);
    expect(names).toContain('Your note: Check this against chapter 3');
    expect(names.filter((n) => n.startsWith('Your note:'))).toHaveLength(1);
  });

  it('announces the heading as an alert, and only the heading', async () => {
    const elements = await show([refused('a', 'First quote', null)]);
    const heading = elements.find((e) => e.name.startsWith('Needs attention'));
    expect(heading?.name).toBe('Needs attention: 1 change was not saved');
    expect(heading?.role).toBe('alert');
    expect(heading?.live).toBe('polite');
    expect(elements.filter((e) => e.role === 'alert')).toHaveLength(1);
  });
});

describe('telling VoiceOver about a new refusal', () => {
  const one = [refused('a', 'First quote', null)];
  const two = [...one, refused('b', 'Second quote', null)];

  it('announces the heading when the refused count goes up', async () => {
    await show([]);
    expect(h.announce).not.toHaveBeenCalled();
    await rerender(one);
    expect(h.announce).toHaveBeenCalledTimes(1);
    expect(h.announce).toHaveBeenLastCalledWith(
      'Needs attention: 1 change was not saved'
    );
    await rerender(two);
    expect(h.announce).toHaveBeenCalledTimes(2);
    expect(h.announce).toHaveBeenLastCalledWith(
      'Needs attention: 2 changes were not saved'
    );
  });

  it('stays quiet on the first render, on a re-render and on a decrease', async () => {
    await show(two);
    expect(h.announce).not.toHaveBeenCalled();
    await rerender(two);
    expect(h.announce).not.toHaveBeenCalled();
    await rerender(one);
    expect(h.announce).not.toHaveBeenCalled();
    await rerender([]);
    expect(h.announce).not.toHaveBeenCalled();
  });

  it('leaves Android to its live region instead of speaking twice', async () => {
    h.os = 'android';
    await show([]);
    await rerender(one);
    expect(h.announce).not.toHaveBeenCalled();
  });
});
