import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#0A0A0A",
        surface: "#111113",
        raised: "#18181B",
        line: "#232327",
        ink: "#EDEDEF",
        soft: "#A8A8B3",
        faint: "#7F7F8C",
        primary: { DEFAULT: "#6366F1", soft: "#A5B4FC", deep: "#4F46E5" },
        ok: "#22C55E",
        warn: "#F59E0B",
        bad: "#EF4444",
      },
      fontFamily: {
        sans: ["var(--font-geist-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "monospace"],
      },
      keyframes: {
        ring: {
          "0%": { transform: "scale(1)", opacity: "0.7" },
          "100%": { transform: "scale(1.55)", opacity: "0" },
        },
      },
      animation: { ring: "ring 2s ease-out infinite" },
    },
  },
  plugins: [],
};
export default config;
