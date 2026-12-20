import type { Config } from 'tailwindcss';

/** Utilities backed by Forma tokens, e.g. `text-forma-muted`, `rounded-card`. */
const token = (name: string) => `var(--forma-${name})`;

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        forma: {
          canvas: token('color-canvas'),
          surface: token('color-surface'),
          'surface-raised': token('color-surface-raised'),
          subtle: token('color-subtle'),
          text: token('color-text'),
          muted: token('color-text-muted'),
          'on-accent': token('color-text-on-accent'),
          accent: token('color-accent'),
          'accent-hover': token('color-accent-hover'),
          'accent-text': token('color-accent-text'),
          'accent-subtle': token('color-accent-subtle'),
          border: token('color-border'),
          'border-strong': token('color-border-strong'),
          'focus-ring': token('color-focus-ring'),
          overlay: token('color-overlay'),
          danger: token('color-danger'),
          'danger-subtle': token('color-danger-subtle'),
        },
      },
      fontFamily: {
        heading: token('font-heading'),
        body: token('font-body'),
      },
      borderRadius: {
        card: token('radius-card'),
        control: token('radius-control'),
      },
      transitionDuration: {
        forma: token('motion-duration'),
      },
    },
  },
  plugins: [],
};
export default config;
