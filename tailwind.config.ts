import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: "#13202b",
        muted: "#71808d",
        line: "#e7e4dc",
        paper: "#f5f3ec",
        panel: "#fffefb",
        navy: "#07111d",
      },
      fontFamily: {
        sans: ["PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", "system-ui", "sans-serif"],
        display: ["Songti SC", "STSong", "serif"],
      },
      boxShadow: {
        panel: "0 24px 80px rgba(1, 8, 14, 0.38)",
      },
      screens: {
        compact: { max: "1050px" },
        mobile: { max: "780px" },
        phone: { max: "480px" },
      },
    },
  },
  plugins: [],
};

export default config;
