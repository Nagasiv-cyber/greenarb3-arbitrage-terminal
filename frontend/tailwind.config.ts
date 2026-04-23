import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './hooks/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        'cyber-bg':     '#0b0f12',
        'cyber-bg2':    '#0d1318',
        'cyber-bg3':    '#111820',
        'cyber-green':  '#00ff9d',
        'cyber-green2': '#00c977',
        'cyber-red':    '#ff4b4b',
        'cyber-orange': '#ff8c00',
        'cyber-dim':    '#1a2a22',
        'cyber-text':   '#c8d6e5',
        'cyber-muted':  '#4a6a5a',
        'cyber-border': '#1e3a2a',
      },
      fontFamily: {
        mono: ['"Share Tech Mono"', 'monospace'],
        sans: ['Rajdhani', 'sans-serif'],
      },
      animation: {
        'pulse-green': 'pulseGreen 2s ease-in-out infinite',
        'pulse-red':   'pulseRed 1.5s ease-in-out infinite',
        'blink':       'blink 1s step-end infinite',
        'float':       'float 3s ease-in-out infinite',
      },
      keyframes: {
        pulseGreen: {
          '0%,100%': { boxShadow: '0 0 4px #00ff9d44, inset 0 0 4px #00ff9d11' },
          '50%':     { boxShadow: '0 0 24px #00ff9d88, inset 0 0 12px #00ff9d22' },
        },
        pulseRed: {
          '0%,100%': { boxShadow: '0 0 4px #ff4b4b44, inset 0 0 4px #ff4b4b11' },
          '50%':     { boxShadow: '0 0 24px #ff4b4b88, inset 0 0 12px #ff4b4b22' },
        },
        blink: {
          '0%,100%': { opacity: '1' },
          '50%':     { opacity: '0' },
        },
        float: {
          '0%,100%': { transform: 'translateY(0px)' },
          '50%':     { transform: 'translateY(-4px)' },
        },
      },
    },
  },
  plugins: [],
};
export default config;
