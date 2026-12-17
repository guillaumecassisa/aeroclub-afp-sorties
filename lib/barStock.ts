import type { BarProduct } from "./types";

/** Pictogramme d'un article : toutes les boissons sans alcool ont le même, les boissons alcoolisées un autre */
export function productIcon(p: Pick<BarProduct, "category" | "alcoholic">) {
  if (p.category === "snacks") return "🍫";
  return p.alcoholic ? "🍺" : "🥤";
}

/** Seuil d'alerte : 20 % (arrondi) du stock atteint au dernier réapprovisionnement */
export function lowThreshold(p: Pick<BarProduct, "stock_full">) {
  return Math.round((p.stock_full ?? 0) * 0.2);
}

/** Article à réapprovisionner (stock suivi, à 20 % de la fin ou épuisé) */
export function isLowStock(p: Pick<BarProduct, "stock" | "stock_full" | "active">) {
  if (p.stock == null || p.active === false) return false;
  return p.stock <= lowThreshold(p) || p.stock === 0;
}

export const lowStockProducts = (products: BarProduct[]) => products.filter(isLowStock).sort((a, b) => (a.stock ?? 0) - (b.stock ?? 0));
