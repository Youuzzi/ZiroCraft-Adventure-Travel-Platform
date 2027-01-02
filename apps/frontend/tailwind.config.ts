import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        background: 'var(--color-background)',
        surface: {
          DEFAULT: 'var(--color-surface)',
          raised: 'var(--color-surface-raised)',
          muted: 'var(--color-surface-muted)',
        },
        ink: {
          DEFAULT: 'var(--color-ink)',
          secondary: 'var(--color-ink-secondary)',
          muted: 'var(--color-ink-muted)',
        },
        accent: {
          DEFAULT: 'var(--color-accent)',
          hover: 'var(--color-accent-hover)',
          ink: 'var(--color-accent-ink)',
          soft: 'var(--color-accent-soft)',
          foreground: 'var(--color-on-accent)',
        },
        forest: 'var(--color-brand-secondary)',
        positive: 'var(--color-positive)',
        negative: 'var(--color-negative)',
        warning: 'var(--color-warning)',
        info: 'var(--color-info)',
        focus: 'var(--color-focus)',
        slate: {
          50: 'var(--color-background)',
          100: 'var(--color-surface-muted)',
          200: 'var(--color-border)',
          300: '#d2c8bb',
          400: 'var(--color-ink-muted)',
          500: 'var(--color-ink-muted)',
          600: 'var(--color-ink-secondary)',
          700: 'var(--color-ink-secondary)',
          800: '#332c24',
          900: 'var(--color-ink)',
          950: '#17130f',
        },
        brand: {
          50: '#e4e7e0',
          100: '#d0d7cd',
          600: 'var(--color-brand-secondary)',
          700: 'var(--color-brand-primary)',
          900: '#292c28',
        },
        blue: {
          50: '#e4e7e0',
          100: '#d0d7cd',
          200: '#b5c1b1',
          300: '#95a78f',
          400: '#748b70',
          500: '#5c735b',
          600: 'var(--color-brand-secondary)',
          700: 'var(--color-brand-secondary)',
          900: '#263a2d',
        },
        amber: {
          50: 'var(--color-accent-soft)',
          100: '#e7d2aa',
          700: 'var(--color-warning)',
          800: '#6e4e19',
        },
      },
      fontFamily: {
        sans: ['var(--font-sans)'],
        editorial: ['var(--font-editorial)'],
      },
      spacing: {
        group: 'var(--space-group)',
        card: 'var(--space-card)',
        page: 'var(--space-page)',
        section: 'var(--space-section)',
      },
      borderRadius: {
        control: 'var(--radius-control)',
        card: 'var(--radius-card)',
        panel: 'var(--radius-panel)',
      },
      boxShadow: {
        control: 'var(--shadow-control)',
        floating: 'var(--shadow-floating)',
      },
      transitionTimingFunction: {
        travel: 'var(--motion-ease)',
      },
      transitionDuration: {
        fast: 'var(--motion-fast)',
        menu: 'var(--motion-menu)',
      },
    },
  },
  plugins: [],
};

export default config;
