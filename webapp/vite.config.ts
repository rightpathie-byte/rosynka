import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/** The page outside Telegram asks the server nothing, so it learns the shop's name, bot and mode when it is built. */
const wrangler = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
function shopVar(name: string): string {
  const value = new RegExp(`^\\s*"${name}":\\s*"([^"]+)"`, "m").exec(wrangler)?.[1];
  if (!value) throw new Error(`wrangler.jsonc: ${name} is empty`);
  return value;
}

export default defineConfig({
  define: {
    "import.meta.env.VITE_BOT_USERNAME": JSON.stringify(shopVar("BOT_USERNAME")),
    "import.meta.env.VITE_SHOP_NAME": JSON.stringify(shopVar("SHOP_NAME")),
    "import.meta.env.VITE_SHOP_MODE": JSON.stringify(shopVar("MODE")),
  },
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [react(), tailwindcss()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
  server: {
    // `npm run dev:webapp` + `wrangler dev` side by side: API calls go to the local Worker.
    proxy: { "/api": "http://localhost:8787" },
  },
});
