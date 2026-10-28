import source from "../../../contracts/products.json";
import { existsSync } from "node:fs";

// Contract content is never duplicated. Artwork is a frontend-only fallback.
export const products = source.map((product) => ({
  ...product,
  artwork: existsSync(new URL(`../../public${product.image}`, import.meta.url))
    ? product.image
    : `/images/products/${product.slug}.svg`,
}));
export type Product = (typeof products)[number];
export const heroImage = existsSync(
  new URL("../../public/images/hero.webp", import.meta.url),
)
  ? "/images/hero.webp"
  : "/images/hero.svg";
