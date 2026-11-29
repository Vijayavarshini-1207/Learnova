import typography from '@tailwindcss/typography'
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: { extend: { colors: { brand: { DEFAULT: '#0D9488', light: '#14B8A6', mint: '#CCFBF1', accent: '#F59E0B', bg: '#F8FAFC', ink: '#1E293B', muted: '#64748B' } },
    fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] } } },
  plugins: [typography],
}