/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        ku: {
          bg: "var(--ku-bg)",
          elevated: "var(--ku-bg-elevated)",
          surface: "var(--ku-surface)",
          surface2: "var(--ku-surface-2)",
          border: "var(--ku-border)",
          text: "var(--ku-text)",
          muted: "var(--ku-muted)",
          faint: "var(--ku-faint)",
          accent: "var(--ku-accent)",
          accentDim: "var(--ku-accent-dim)",
          accentText: "var(--ku-accent-text)",
          ok: "var(--ku-ok)",
          warn: "var(--ku-warn)",
          danger: "var(--ku-danger)",
        },
        primary: "var(--ku-accent)",
        secondary: "#38bdf8",
      },
      fontFamily: {
        display: ["var(--font-display)", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      maxWidth: {
        ku: "72rem",
      },
      transitionDuration: {
        ku: "var(--ku-motion)",
      },
      boxShadow: {
        ku: "var(--ku-shadow)",
      },
    },
  },
  plugins: [],
};
