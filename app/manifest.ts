import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Candle Story",
    short_name: "Candle Story",
    description: "The story of a token's move. Data by CoinGecko.",
    start_url: "/",
    display: "standalone",
    background_color: "#07080d",
    theme_color: "#672CC0",
    icons: [
      { src: "/logo/logo-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/logo/logo-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
