import Link from "next/link";
import type { BarProduct } from "@/lib/types";
import { lowStockProducts, productIcon } from "@/lib/barStock";

/** Alerte rouge : articles à 20 % de la fin de leur stock (trésorier et administrateurs) */
export function LowStockAlert({ products }: { products: BarProduct[] }) {
  const low = lowStockProducts(products);
  if (!low.length) return null;
  return (
    <div role="alert" className="mb-5 rounded-xl border border-danger/40 bg-danger-soft p-4 text-sm text-danger">
      <p className="font-bold">⚠️ À réapprovisionner : {low.length} article{low.length > 1 ? "s" : ""}</p>
      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
        {low.map((p) => (
          <li key={p.id}>
            {productIcon(p)} <strong>{p.name}</strong> : {p.stock === 0 ? "épuisé" : `plus que ${p.stock}`}
          </li>
        ))}
      </ul>
      <Link href="/bar/tresorerie?onglet=stock" className="mt-2 inline-block font-semibold underline">
        Gérer le stock →
      </Link>
    </div>
  );
}
