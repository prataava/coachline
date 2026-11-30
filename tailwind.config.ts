import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // COACHLINE — dark premium + aksen hijau stadion
        pitch: {
          50: "#e9f9ef",
          100: "#c8f2d4",
          200: "#93e3ab",
          300: "#54cf7d",
          400: "#22b45c",
          500: "#16a34a",
          600: "#0e7c36",
          700: "#0c612c",
          800: "#0d4d26",
          900: "#0b4020",
          950: "#041f10",
        },
        night: {
          900: "#0a0f0d",
          800: "#101613",
          700: "#171f1b",
          600: "#202b25",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
