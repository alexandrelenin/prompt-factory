/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        dark: {
          900: '#0A0E17',
          800: '#0F1421',
          700: '#151B2B',
          600: '#1C2438',
          500: '#242D44',
          400: '#2E3A52',
          300: '#3D4F6F',
        },
        brand: {
          primary: '#00C2FF',
          secondary: '#0099CC',
          accent: '#00E5FF',
          green: '#00E676',
          red: '#FF5252',
          yellow: '#FFD740',
          orange: '#FF9100',
        }
      }
    },
  },
  plugins: [],
}
