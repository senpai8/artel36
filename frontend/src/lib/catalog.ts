import source from "../../../contracts/products.json";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
// Build bundles relocate import.meta.url; resolve public files from the frontend cwd.
const publicFile = (path: string) => resolve(process.cwd(), "public", path.replace(/^\//, ""));

// Contract content is never duplicated. Artwork is a frontend-only fallback.
export const products = source.map((product) => ({
  ...product,
  artwork: existsSync(publicFile(product.image))
    ? product.image
    : `/images/products/${product.slug}.svg`,
}));
export type Product = (typeof products)[number];
export const heroImage = existsSync(
  publicFile("/images/hero.webp"),
)
  ? "/images/hero.webp"
  : "/images/hero.svg";

export const ogImage = existsSync(publicFile("/images/og-artel36.webp"))
  ? { src: "/images/og-artel36.webp", width: 1733, height: 908, type: "image/webp" }
  : { src: "/images/og-artel36.png", width: 1200, height: 630, type: "image/png" };
