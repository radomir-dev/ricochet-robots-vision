import basicSsl from "@vitejs/plugin-basic-ssl";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: "./",
  plugins: [
    ...(process.env.HTTPS ? [basicSsl()] : []),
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
  ],
  server: {
    proxy: { "/api": "http://localhost:5175" },
  },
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
