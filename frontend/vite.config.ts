import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Local development proxies /api to the FastAPI server; in Docker, Nginx does the proxying.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { "/api": { target: process.env.VITE_PROXY_TARGET ?? "http://localhost:8000", changeOrigin: true } },
  },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks: { three: ["three", "@react-three/fiber", "@react-three/drei"] },
      },
    },
  },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
