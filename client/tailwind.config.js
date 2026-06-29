/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#faf8f3', // off-white app background
        card: '#fffefb',
        line: '#e9e3d7', // hairline borders
        ink: '#2b2a26', // primary text
        muted: '#7a756b', // secondary text
        faint: '#a8a294',
        accent: '#3f7d6e', // calm teal-green
        'accent-soft': '#e7f0ec',
        well: '#4f9d69', // VAS well-controlled
        partly: '#e0a32e', // partly
        uncontrolled: '#cf5a4e', // uncontrolled
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Helvetica', 'Arial', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 1px 2px rgba(43, 42, 38, 0.04), 0 4px 16px rgba(43, 42, 38, 0.05)',
      },
      borderRadius: {
        xl2: '1.25rem',
      },
    },
  },
  plugins: [],
};
