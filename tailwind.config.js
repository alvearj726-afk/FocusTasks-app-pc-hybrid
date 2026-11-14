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
        focus: {
          darkest: '#0B192C',
          navy: '#1E3E62',
          teal: '#008779',
          cyan: '#00ADB5',
          lightTeal: '#E6FFFA',
          softBg: '#F8FAFC',
          darkBg: '#090D16',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      }
    },
  },
  plugins: [],
}

