import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { quarterApi } from "./tools/quarterApi.ts";
import { reviewApi } from "./tools/reviewApi.ts";

export default defineConfig({
  base: "./",
  plugins: [
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "Ricochet Robots Vision",
        short_name: "Ricochet CV",
        description: "Read a Ricochet Robots board from a photo and solve it.",
        display: "standalone",
        start_url: ".",
        background_color: "#0b1017",
        theme_color: "#0b1017",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
        ],
      },
    }),
    quarterApi(),
    reviewApi(),
  ],
  build: {
    rollupOptions: {
      input: {
        main: "index.html",
        review: "review.html",
        quarters: "quarters.html",
      },
    },
  },
});
