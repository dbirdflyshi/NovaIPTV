/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./src/renderer/index.html",
    "./src/renderer/src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'accent-primary': 'var(--theme-primary)',
        'accent-secondary': '#e50914',
        'bg-primary': '#0a0a0c',
        'bg-secondary': '#141416',
        'bg-tertiary': '#1e1e21',
      },
      transitionProperty: {
        'smooth': 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
      }
    },
  },
  plugins: [],
}
