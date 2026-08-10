import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        base: {
          DEFAULT: '#EAEEF3',
          light: '#F3F5F8',
          dark: '#E2E7ED'
        },
        ink: {
          DEFAULT: '#3A4250',
          soft: '#6B7280',
          faint: '#9AA3AF'
        },
        accent: {
          50: '#EAF6F5',
          100: '#D3ECEA',
          300: '#8FCBC6',
          500: '#4C9A94',
          600: '#417F7A',
          700: '#356663'
        },
        status: {
          pass: { bg: '#DBF2E3', fg: '#1F7A4D' },
          conditional: { bg: '#FCEFD1', fg: '#8A5A00' },
          fail: { bg: '#FBE1E1', fg: '#B3261E' },
          unknown: { bg: '#E7E9EC', fg: '#5B6470' },
          clarification: { bg: '#E4E7FB', fg: '#4145A8' }
        },
        risk: {
          critical: { bg: '#F8D7DA', fg: '#842029' },
          high: { bg: '#FCE4CC', fg: '#95530A' },
          medium: { bg: '#FDF3CD', fg: '#7A5B00' },
          low: { bg: '#E2F0E5', fg: '#2F5D3A' }
        }
      },
      borderRadius: {
        xl2: '18px'
      },
      boxShadow: {
        raised: '7px 7px 16px rgba(163,177,198,0.55), -7px -7px 16px rgba(255,255,255,0.85)',
        'raised-sm': '4px 4px 10px rgba(163,177,198,0.5), -4px -4px 10px rgba(255,255,255,0.8)',
        pressed: 'inset 4px 4px 10px rgba(163,177,198,0.5), inset -4px -4px 10px rgba(255,255,255,0.85)',
        'pressed-sm': 'inset 3px 3px 6px rgba(163,177,198,0.45), inset -3px -3px 6px rgba(255,255,255,0.8)',
        'raised-accent': '7px 7px 16px rgba(76,154,148,0.35), -7px -7px 16px rgba(255,255,255,0.85)'
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', 'sans-serif']
      }
    }
  },
  plugins: []
};

export default config;
