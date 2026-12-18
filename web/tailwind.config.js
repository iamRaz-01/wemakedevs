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
          600: "#A12B4B",
          500: "#BD3B5D",
          400: "#D46581",
          300: "#E697AA",
          200: "#F2C7D2",
          100: "#F9EBEF",
          50: "#FDF5F7",
        },
        gold: {
          900: "#5C410A",
          800: "#7A5811",
          700: "#916A17",
          600: "#A67C1E",
          500: "#C99E32",
          400: "#DFB84D",
          300: "#EED27B",
          200: "#F7E5A8",
          100: "#FBF3DA",
          50: "#FEFBF0",
        },
        ivory: "#FCF8F1",
      },
      fontFamily: {
        display: ['"Playfair Display"', "Georgia", "serif"],
        sans: ['"Plus Jakarta Sans"', "system-ui", "-apple-system", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};
