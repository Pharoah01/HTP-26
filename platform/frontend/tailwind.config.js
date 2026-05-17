/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0a0714',
        surface: 'rgba(18,12,36,0.9)',
        border: '#2e2350',
        'border-accent': '#5f3ac7',
        purple: '#6f35ff',
        'purple-2': '#9b7dff',
        muted: '#c6b8e8',
        text: '#f4f0ff',
      },
      fontFamily: {
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
        pixel: ['"Press Start 2P"', 'monospace'],
      },
      backgroundImage: {
        'grid-lines': `
          linear-gradient(to right, rgba(155,125,255,0.08) 1px, transparent 1px),
          linear-gradient(to bottom, rgba(155,125,255,0.08) 1px, transparent 1px)
        `,
      },
      backgroundSize: {
        'grid': '26px 26px',
      },
      animation: {
        'page-in': 'pageIn 320ms ease',
        'pulse-slow': 'pulse 3s cubic-bezier(0.4,0,0.6,1) infinite',
      },
      keyframes: {
        pageIn: {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [require('@tailwindcss/forms')],
};
