import localFont from "next/font/local";

// Mabry Pro — Gumroad's typeface, self-hosted from src/app/fonts. Weight 600
// (semibold) and 800 (extrabold) aren't shipped, so the browser resolves those
// to the nearest available face (500/700 and 700/900).
//
// Defined in its own module so the global error page, which replaces the root
// layout, loads the same face.
export const mabry = localFont({
  src: [
    { path: "./fonts/MabryPro-Light.woff2", weight: "300", style: "normal" },
    { path: "./fonts/MabryPro-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/MabryPro-Medium.woff2", weight: "500", style: "normal" },
    { path: "./fonts/MabryPro-Bold.woff2", weight: "700", style: "normal" },
    { path: "./fonts/MabryPro-Black.woff2", weight: "900", style: "normal" },
  ],
  variable: "--font-mabry",
  display: "swap",
});
