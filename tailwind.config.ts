import type { Config } from "tailwindcss";
const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        hud: ["Orbitron", "monospace"],
        mono: ["Share Tech Mono", "monospace"],
        body: ["Chakra Petch", "sans-serif"],
      },
      colors: {
        bg: "#030d12",
        cyan: "#00dfc4",
        ghost: {
          panel: "rgba(3,18,26,0.96)",
          border: "rgba(0,220,190,0.16)",
          text: "#9dd4cc",
          dim: "rgba(120,180,170,0.45)",
          bright: "#e0fff9",
        },
      },
    },
  },
  plugins: [],
};
export default config;
