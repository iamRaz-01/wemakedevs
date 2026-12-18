/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        maroon: {
          950: "#2B0610",
          900: "#4A0E1E",
          800: "#68162C",
          700: "#85203B",
          100: "#F9EBEF",
          50: "#FDF5F7",
        },
        gold: {
          600: "#A67C1E",
          500: "#C99E32",
          400: "#DFB84D",
          300: "#EED27B",
          100: "#FBF3DA",
          50: "#FEFBF0",
        },
        ivory: "#FCF8F1",
      },
      fontFamily: {
        display: ["Georgia", "Cambria", "Times New Roman", "serif"],
        sans: ["system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
      },
    },
  },
  plugins: [],
};
