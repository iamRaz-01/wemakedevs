/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        // Seating zone colors on the deep emerald map panel
        "draught-zone": "rgb(var(--zone-draughty-rgb) / <alpha-value>)",
        "on-draught-zone": "rgb(var(--text-ink-rgb) / <alpha-value>)",
        "draught-zone-container": "rgb(var(--zone-draughty-rgb) / <alpha-value>)",
        "on-draught-zone-container": "rgb(var(--text-ink-rgb) / <alpha-value>)",

        "neutral-zone": "rgb(var(--zone-neutral-rgb) / <alpha-value>)",
        "neutral-zone-container": "rgb(var(--zone-neutral-rgb) / <alpha-value>)",
        "on-neutral-zone-container": "rgb(var(--text-ink-rgb) / <alpha-value>)",

        "warm-zone": "rgb(var(--zone-warm-rgb) / <alpha-value>)",
        "on-warm-zone": "rgb(var(--text-ink-rgb) / <alpha-value>)",
        "warm-zone-container": "rgb(var(--zone-warm-rgb) / <alpha-value>)",
        "on-warm-zone-container": "rgb(var(--text-ink-rgb) / <alpha-value>)",

        // Core emerald + ivory + rose palette (no red, gold, blue, slate, plum, blush)
        "light-primary": "rgb(var(--primary-rgb) / <alpha-value>)",
        "light-on-primary": "rgb(var(--bg-card-rgb) / <alpha-value>)",
        "light-primary-container": "rgb(var(--primary-hover-rgb) / <alpha-value>)",
        "light-on-primary-container": "rgb(var(--bg-card-rgb) / <alpha-value>)",
        "light-primary-tint": "rgb(var(--primary-tint-rgb) / <alpha-value>)",
        "light-on-primary-tint": "rgb(var(--text-ink-rgb) / <alpha-value>)",

        "map-panel": "rgb(var(--map-panel-rgb) / <alpha-value>)",
        rose: "rgb(var(--rose-rgb) / <alpha-value>)",
        "rose-soft": "rgb(var(--rose-soft-rgb) / <alpha-value>)",

        success: "rgb(var(--primary-rgb) / <alpha-value>)",
        "on-success": "rgb(var(--bg-card-rgb) / <alpha-value>)",
        "success-container": "rgb(var(--primary-tint-rgb) / <alpha-value>)",
        "on-success-container": "rgb(var(--text-ink-rgb) / <alpha-value>)",

        "light-error": "rgb(var(--rose-rgb) / <alpha-value>)",
        "on-error": "rgb(var(--bg-card-rgb) / <alpha-value>)",
        "light-error-container": "rgb(var(--rose-soft-rgb) / <alpha-value>)",
        "on-error-container": "rgb(var(--text-ink-rgb) / <alpha-value>)",

        "light-background": "rgb(var(--bg-page-rgb) / <alpha-value>)",
        "light-on-background": "rgb(var(--text-ink-rgb) / <alpha-value>)",
        "light-surface": "rgb(var(--bg-page-rgb) / <alpha-value>)",
        "light-surface-bright": "rgb(var(--bg-card-rgb) / <alpha-value>)",
        "light-surface-container-lowest": "rgb(var(--bg-card-rgb) / <alpha-value>)",
        "light-surface-container-low": "rgb(var(--bg-cream-rgb) / <alpha-value>)",
        "light-surface-container": "rgb(var(--primary-tint-rgb) / <alpha-value>)",
        "light-surface-container-high": "rgb(var(--zone-neutral-rgb) / <alpha-value>)",
        "light-on-surface": "rgb(var(--text-ink-rgb) / <alpha-value>)",
        "light-on-surface-variant": "rgb(var(--text-muted-rgb) / <alpha-value>)",
        "light-outline": "rgb(var(--border-strong-rgb) / <alpha-value>)",
        "light-outline-variant": "rgb(var(--border-warm-rgb) / <alpha-value>)",
      },
      spacing: {
        xs: "4px",
        sm: "8px",
        md: "16px",
        lg: "24px",
        xl: "32px",
        "2xl": "40px",
      },
      borderRadius: {
        sm: "12px",
        DEFAULT: "16px",
        md: "16px",
        lg: "20px",
        xl: "24px",
        "2xl": "28px",
        full: "9999px",
      },
      boxShadow: {
        sm: "0 4px 12px -4px rgba(12, 59, 52, 0.06)",
        md: "0 8px 24px rgba(12, 59, 52, 0.07)",
        lg: "0 16px 36px -8px rgba(12, 59, 52, 0.14)",
      },
      fontFamily: {
        brand: ['"Newsreader"', '"Playfair Display"', "Georgia", "serif"],
        "splash-brand": ['"Cormorant Garamond"', '"Playfair Display"', "Georgia", "serif"],
        display: ['"Playfair Display"', "Georgia", "serif"],
        headline: ['"Playfair Display"', "Georgia", "serif"],
        body: ['"DM Sans"', "system-ui", "-apple-system", "sans-serif"],
        label: ['"DM Sans"', "system-ui", "-apple-system", "sans-serif"],
        mono: ['"DM Sans"', "system-ui", "-apple-system", "sans-serif"],
      },
      fontSize: {
        "display-md": ["34px", { lineHeight: "42px", letterSpacing: "-0.02em", fontWeight: "700" }],
        "headline-lg": ["28px", { lineHeight: "34px", letterSpacing: "-0.015em", fontWeight: "700" }],
        "headline-md": ["24px", { lineHeight: "30px", letterSpacing: "-0.01em", fontWeight: "600" }],
        "headline-sm": ["20px", { lineHeight: "26px", fontWeight: "600" }],
        "body-lg": ["16px", { lineHeight: "24px", fontWeight: "400" }],
        "body-md": ["15px", { lineHeight: "22px", fontWeight: "400" }],
        "body-sm": ["14px", { lineHeight: "20px", fontWeight: "400" }],
        "label-lg": ["15px", { lineHeight: "20px", fontWeight: "600" }],
        "label-md": ["14px", { lineHeight: "19px", fontWeight: "500" }],
        "label-sm": ["14px", { lineHeight: "18px", fontWeight: "600" }],
      },
    },
  },
  plugins: [],
};
