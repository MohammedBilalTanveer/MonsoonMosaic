/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: "#0f1f2e", soft: "#3b4f63", mute: "#64788c" },
        surface: { DEFAULT: "#ffffff", alt: "#f3f6f9", line: "#d9e2ea" },
        water: { 50: "#ecf8fd", 100: "#d2eefa", 500: "#0e8fc4", 600: "#0b76a5", 700: "#0a5f86", 900: "#0b3a52" },
        attn: { 50: "#fff7e6", 100: "#ffecc2", 500: "#d98300", 700: "#8a5300" },
        alert: { 50: "#fdeeee", 100: "#fad4d4", 500: "#d13b3b", 700: "#9a2121" },
        ok: { 50: "#eaf7ef", 500: "#1f9d5b", 700: "#16703f" },
      },
      fontFamily: {
        sans: ['"Inter"', "system-ui", "-apple-system", '"Segoe UI"', "Roboto", "sans-serif"],
      },
    },
  },
  plugins: [],
};
