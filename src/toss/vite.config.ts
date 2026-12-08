import { fileURLToPath } from "node:url";
import aitDevtools from "@apps-in-toss/devtools/unplugin";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig(({ mode, command }) => ({
  publicDir: "../../public",
  envDir: false,
  envPrefix: [],
  plugins: [command === "serve" && aitDevtools.vite(), react(), tailwindcss()],
  resolve: { dedupe: ["react", "react-dom", "@emotion/react"] },
  define: {
    "import.meta.env.VITE_API_BASE_URL": JSON.stringify(
      mode === "toss-connected" ? "https://banglog-plus.vercel.app" : "",
    ),
  },
  server: {
    host: "127.0.0.1",
    port: 5174,
    strictPort: true,
    fs: { allow: [fileURLToPath(new URL("../../", import.meta.url))] },
  },
  build: {
    outDir: "../../.local/toss-web",
    emptyOutDir: true,
  },
}));
