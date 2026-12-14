import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

// The portal's own colour system. Screens use the familiar Tailwind ramp names,
// and every ramp is defined here, so there is one place to change the look.
//   slate    cool paper and ink          primary  pine, the one brand colour
//   river    links between records       clay     attention that is not an error
//   emerald / amber / rose               status only: good, caution, stop
//   violet   berry, marks AI-touched and restated values
const river = { 50: "#eef5fa", 100: "#dbeaf4", 200: "#b9d6e8", 300: "#8abad7", 400: "#4f95bf", 500: "#1f74a8", 600: "#1f6a99", 700: "#1b587f", 800: "#174866", 900: "#143b54", 950: "#0c2536" };
const pine = { 50: "#eef5f2", 100: "#d8e8e1", 200: "#b4d2c7", 300: "#85b5a4", 400: "#4f9280", 500: "#2c7462", 600: "#1e5f50", 700: "#164c40", 800: "#103b32", 900: "#0b2c25", 950: "#061b17" };
const clay = { 50: "#fcf2ea", 100: "#f8e1d0", 200: "#f0c4a5", 300: "#e6a277", 400: "#dd8750", 500: "#d9742f", 600: "#b95a1c", 700: "#944617", 800: "#763917", 900: "#5f2f15", 950: "#341708" };

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#f1f4f2",
        slate: { 50: "#f6f8f7", 100: "#eaeeec", 200: "#d8dfdc", 300: "#bdc8c3", 400: "#778882", 500: "#586a64", 600: "#44554f", 700: "#33423d", 800: "#22302b", 900: "#14201c", 950: "#0b1411" },
        primary: { DEFAULT: pine[700], foreground: "#ffffff", ...pine },
        river,
        clay,
        blue: river,
        sky: river,
        cyan: river,
        indigo: pine,
        teal: pine,
        orange: clay,
        violet: { 50: "#faf1f6", 100: "#f4e0ea", 200: "#e8c4d6", 300: "#d79bb9", 400: "#c06d97", 500: "#a8447a", 600: "#963a6b", 700: "#7f315a", 800: "#68294b", 900: "#55233e", 950: "#311223" },
        emerald: { 50: "#edf7f0", 100: "#d5ecdc", 200: "#aed9bc", 300: "#7cbf93", 400: "#469f67", 500: "#26844b", 600: "#1c713d", 700: "#175b32", 800: "#144829", 900: "#103a22", 950: "#072012" },
        amber: { 50: "#fbf6e7", 100: "#f6e9c4", 200: "#ecd591", 300: "#dfbb55", 400: "#cfa21d", 500: "#b98a00", 600: "#977000", 700: "#775800", 800: "#5f4600", 900: "#4c3800", 950: "#2a1f00" },
        rose: { 50: "#fbf0ee", 100: "#f7ddd9", 200: "#efbfb8", 300: "#e2958a", 400: "#d5695a", 500: "#c8493a", 600: "#b1392b", 700: "#932d21", 800: "#78261c", 900: "#632119", 950: "#370f0a" },
        border: "#d8dfdc",
        background: "#f1f4f2",
        foreground: "#14201c",
        ring: pine[600],
        muted: { DEFAULT: "#eaeeec", foreground: "#586a64" },
        accent: { DEFAULT: pine[50], foreground: pine[900] },
        card: { DEFAULT: "#ffffff", foreground: "#14201c" },
        popover: { DEFAULT: "#ffffff", foreground: "#14201c" },
      },
      fontFamily: {
        sans: ['"Hanken Grotesk Variable"', '"Nirmala UI"', '"Noto Sans Devanagari"', '"Noto Sans Kannada"', "system-ui", "sans-serif"],
      },
      borderRadius: { sm: "2px", DEFAULT: "3px", md: "4px", lg: "6px", xl: "6px", "2xl": "8px" },
      boxShadow: {
        sm: "none",
        pop: "0 1px 0 rgba(20,32,28,.06), 0 12px 32px -12px rgba(20,32,28,.28)",
      },
      keyframes: { "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } } },
      animation: { "fade-in": "fade-in 140ms ease-out" },
    },
  },
  plugins: [animate],
};

export default config;
