import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 打新日历 Web PWA。默认 base，静态产物由 public/ 提供（calendar.json 由数据 agent 产出后覆盖）。
export default defineConfig({
  plugins: [react()],
  build: {
    target: "es2022",
    sourcemap: false,
  },
});