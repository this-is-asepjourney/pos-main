"use client";

import { Plus, TriangleAlert } from "lucide-react";
import { formatCurrency } from "@/lib/format";
import type { Product } from "@/types/pos";
import { clsx } from "clsx";
import { ProductImage } from "@/components/product-image";

type ProductCardProps = {
  product: Product;
  onAdd: (product: Product) => void;
};

export function ProductCard({ product, onAdd }: ProductCardProps) {
  const lowStock = product.stock > 0 && product.stock <= 10;
  const outOfStock = product.stock <= 0;

  return (
    <article className="group relative flex min-h-72 flex-col justify-between overflow-hidden rounded-3xl bg-white p-4 shadow-[0_2px_12px_rgba(0,0,0,0.04)] ring-1 ring-slate-100 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_12px_32px_rgba(0,0,0,0.08)] hover:ring-slate-200">
      <div>
        <div className="relative">
          <ProductImage
            src={product.imageUrl}
            name={product.name}
            className="h-40 w-full rounded-2xl object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <div className="absolute inset-0 rounded-2xl bg-gradient-to-t from-slate-900/20 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
          <span
            className={clsx(
              "absolute right-3 top-3 rounded-full px-3 py-1.5 text-[10px] font-black uppercase tracking-widest shadow-sm backdrop-blur-md transition-all",
              outOfStock
                ? "bg-rose-500/90 text-white ring-1 ring-rose-500/50"
                : lowStock
                  ? "bg-amber-400/90 text-slate-900 ring-1 ring-amber-400/50"
                  : "bg-white/90 text-slate-700 ring-1 ring-slate-200/50",
            )}
          >
            Stok {product.stock}
          </span>
        </div>
        <div className="mt-4 flex flex-col gap-1 px-1">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
            {product.categoryName}
          </p>
          <h3 className="line-clamp-2 text-base font-bold leading-tight tracking-tight text-slate-900 group-hover:text-indigo-600 transition-colors">
            {product.name}
          </h3>
          <p className="mt-1 text-2xl font-black tracking-tight text-slate-900">
            {formatCurrency(product.price)}
          </p>
        </div>
        {lowStock ? (
          <p className="mt-3 flex items-center gap-2 px-1 text-xs font-semibold text-amber-600">
            <TriangleAlert size={14} />
            Stok mulai menipis
          </p>
        ) : null}
      </div>

      <button
        type="button"
        disabled={outOfStock}
        onClick={() => onAdd(product)}
        className="group/btn mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-3.5 text-sm font-bold text-white shadow-md transition-all hover:bg-indigo-600 hover:shadow-indigo-500/25 active:scale-[0.98] disabled:pointer-events-none disabled:bg-slate-100 disabled:text-slate-400 disabled:shadow-none"
      >
        <Plus size={18} className="transition-transform group-hover/btn:rotate-90" />
        {outOfStock ? "Stok Habis" : "Tambah ke Keranjang"}
      </button>
    </article>
  );
}
