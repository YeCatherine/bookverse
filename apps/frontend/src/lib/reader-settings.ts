/**
 * Reader display settings. Every choice maps to a fixed value, so a stored
 * or forged setting can only ever pick one of these options.
 */
export const READER_OPTIONS = {
  font: [
    { value: 'serif', label: 'Serif', css: 'var(--forma-font-body)' },
    {
      value: 'sans',
      label: 'Sans-serif',
      css: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    },
  ],
  size: [
    { value: 's', label: 'Small', css: '1rem' },
    { value: 'm', label: 'Medium', css: '1.125rem' },
    { value: 'l', label: 'Large', css: '1.375rem' },
    { value: 'xl', label: 'Extra large', css: '1.75rem' },
  ],
  lineHeight: [
    { value: 'compact', label: 'Compact', css: '1.4' },
    { value: 'normal', label: 'Normal', css: '1.65' },
    { value: 'relaxed', label: 'Relaxed', css: '1.9' },
    { value: 'loose', label: 'Loose', css: '2.2' },
  ],
  width: [
    { value: 'narrow', label: 'Narrow', css: '34rem' },
    { value: 'medium', label: 'Medium', css: '42rem' },
    { value: 'wide', label: 'Wide', css: '56rem' },
  ],
  // Forma's own light and dark tokens; "system" follows the device.
  theme: [
    { value: 'system', label: 'Match device', css: '' },
    { value: 'light', label: 'Light', css: 'light' },
    { value: 'dark', label: 'Dark', css: 'dark' },
  ],
} as const;

type Options = typeof READER_OPTIONS;
export type ReaderSettingKey = keyof Options;
export type ReaderSettings = {
  [K in ReaderSettingKey]: Options[K][number]['value'];
};

export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  font: 'serif',
  size: 'm',
  lineHeight: 'normal',
  width: 'medium',
  theme: 'system',
};

export const READER_SETTINGS_KEY = 'bookverse.reader.v1';

/** Stored JSON → settings; unknown keys or values fall back to defaults. */
export function parseReaderSettings(raw: string | null): ReaderSettings {
  let stored: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === 'object') {
      stored = parsed as Record<string, unknown>;
    }
  } catch {
    // Corrupt storage reads as defaults.
  }
  const settings = { ...DEFAULT_READER_SETTINGS };
  for (const key of Object.keys(READER_OPTIONS) as ReaderSettingKey[]) {
    const value = stored[key];
    if (READER_OPTIONS[key].some((option) => option.value === value)) {
      (settings as Record<string, unknown>)[key] = value;
    }
  }
  return settings;
}

/** The CSS value behind a setting. */
export function readerCss(settings: ReaderSettings, key: ReaderSettingKey) {
  const options: readonly { value: string; css: string }[] =
    READER_OPTIONS[key];
  return options.find((option) => option.value === settings[key])!.css;
}
