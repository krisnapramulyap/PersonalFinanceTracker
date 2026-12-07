import type { Config } from "tailwindcss";

export default {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Identitas 2026: hijau teduh + netral hangat (lihat docs/DESIGN_SYSTEM.md)
        brand: {
          50: "#F1F6F2", 100: "#D9E4DA", 200: "#B7CDBC", 300: "#92B39A", 400: "#6C9479",
          500: "#55806A", 600: "#47745D", 700: "#395E4A", 800: "#2E4A3B", 900: "#243B2F", 950: "#131F19",
        },
        slate: {
          50: "#F7F7F4", 100: "#EFF0EA", 200: "#E4E5DF", 300: "#CDCFC7", 400: "#9A9F95",
          500: "#6B7067", 600: "#5A5F57", 700: "#42463F", 800: "#2A2E28", 900: "#1B1E1A", 950: "#111411",
        },
        red: {
          50: "#FBF1EE", 100: "#F5DED8", 200: "#EBBFB4", 300: "#DB9889", 400: "#C77565",
          500: "#B85F4E", 600: "#A5483A", 700: "#8A3A2E", 800: "#6F3027", 900: "#5A2A23", 950: "#31140F",
        },
        income: { DEFAULT: "#2F6B4F", soft: "#F1F6F2", dark: "#86B79D" },
        expense: { DEFAULT: "#A5483A", soft: "#FBF1EE", dark: "#E0917F" },
        transfer: { DEFAULT: "#3B6584", soft: "#EEF3F7", dark: "#8DB4D3" },
        warning: { DEFAULT: "#9A6A16", soft: "#FBF4E6", dark: "#D9AE5C" },
      },
      fontFamily: { sans: ["var(--font-sans)", "system-ui", "sans-serif"] },
      boxShadow: { card: "0 1px 2px rgb(15 23 42 / 0.04), 0 1px 3px rgb(15 23 42 / 0.06)" },
    },
  },
  plugins: [],
} satisfies Config;
