import type { Config } from "tailwindcss";

export default {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#ecfdf5", 100: "#d1fae5", 200: "#a7f3d0", 300: "#6ee7b7", 400: "#34d399",
          500: "#10b981", 600: "#059669", 700: "#047857", 800: "#065f46", 900: "#064e3b", 950: "#022c22",
        },
        income: { DEFAULT: "#059669", soft: "#ecfdf5", dark: "#34d399" },
        expense: { DEFAULT: "#dc2626", soft: "#fef2f2", dark: "#f87171" },
        transfer: { DEFAULT: "#2563eb", soft: "#eff6ff", dark: "#60a5fa" },
        warning: { DEFAULT: "#ea580c", soft: "#fff7ed", dark: "#fb923c" },
      },
      fontFamily: { sans: ["var(--font-sans)", "system-ui", "sans-serif"] },
      boxShadow: { card: "0 1px 2px rgb(15 23 42 / 0.04), 0 1px 3px rgb(15 23 42 / 0.06)" },
    },
  },
  plugins: [],
} satisfies Config;
