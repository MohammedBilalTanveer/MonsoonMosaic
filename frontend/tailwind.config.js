/** @type {import('tailwindcss').Config} */
// Colours are CSS variables (space-separated RGB) defined in src/styles/index.css, so opacity
// modifiers like `border-alert-500/40` keep working and the palette lives in one place.
const v = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;
const scale = (name, steps) => Object.fromEntries(steps.map((s) => [s, v(`${name}-${s}`)]));

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: v("ink"), soft: v("ink-soft"), mute: v("ink-mute") },
        surface: { DEFAULT: v("surface"), alt: v("surface-alt"), raised: v("surface-raised"), line: v("surface-line"), deep: v("surface-deep") },
        water: scale("water", [50, 100, 300, 500, 600, 700, 900]),
        attn: scale("attn", [50, 100, 500, 700]),
        alert: scale("alert", [50, 100, 500, 700]),
        ok: scale("ok", [50, 500, 700]),
        path: scale("path", [500, 700]),
      },
      fontFamily: {
        sans: ['"Inter"', "system-ui", "-apple-system", '"Segoe UI"', "Roboto", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", '"Cascadia Code"', "Consolas", "monospace"],
      },
      boxShadow: {
        panel: "0 1px 0 0 rgb(255 255 255 / 0.03) inset, 0 12px 32px -18px rgb(0 0 0 / 0.7)",
      },
    },
  },
  plugins: [],
};
