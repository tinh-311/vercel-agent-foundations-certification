"use client";

import Image from "next/image";
import Link from "next/link";
import {
  isRunning,
  type ToolPartLike,
  toolError,
  ToolNote,
  ToolProblem,
  ToolRunning,
} from "./tool-status";
import { Badge } from "@/components/ui/badge";
import { formatPrice } from "@/lib/format";

interface Card {
  id: string;
  name: string;
  slug: string;
  price: number;
  currency: string;
  category: string;
  image: string | null;
}

function Thumb({ src, alt, sizes }: { src: string | null; alt: string; sizes: string }) {
  return src ? (
    <Image src={src} alt={alt} fill sizes={sizes} className="object-cover" />
  ) : (
    <div className="flex size-full items-center justify-center text-xs text-muted-foreground">
      No image
    </div>
  );
}

function ProductCards({ products }: { products: Card[] }) {
  return (
    <ul className="grid w-full grid-cols-2 gap-2" aria-label="Products">
      {products.map((p) => (
        <li key={p.id} className="min-w-0">
          <Link
            href={`/products/${p.slug}`}
            className="group block overflow-hidden rounded-lg border bg-card transition-colors hover:border-foreground/30 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <div className="relative aspect-square bg-muted">
              <Thumb src={p.image} alt={p.name} sizes="(max-width: 640px) 45vw, 200px" />
            </div>
            <div className="space-y-0.5 p-2">
              <p className="line-clamp-2 text-sm font-medium leading-snug group-hover:underline">
                {p.name}
              </p>
              <p className="text-sm text-muted-foreground">
                {formatPrice(p.price, p.currency)}
              </p>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function renderShoppingToolPart(part: ToolPartLike, key: string) {
  const name = part.type.slice(5);
  const running = isRunning(part.state);

  switch (name) {
    case "searchProducts": {
      if (running) return <ToolRunning key={key} label="Searching the catalog…" />;
      const err = toolError(part, "The product search failed. Please try again.");
      if (err) return <ToolProblem key={key} message={err} />;
      const out = part.output as { products: Card[]; query: string | null; category: string | null };
      if (!out.products.length) {
        return (
          <ToolNote key={key}>
            No products matched
            {out.query ? ` “${out.query}”` : ""}
            {out.category ? ` in ${out.category}` : ""}.
          </ToolNote>
        );
      }
      return <ProductCards key={key} products={out.products} />;
    }

    case "getAllCategories": {
      if (running) return <ToolRunning key={key} label="Loading categories…" />;
      const err = toolError(part, "Couldn't load categories.");
      if (err) return <ToolProblem key={key} message={err} />;
      const out = part.output as { categories: { slug: string; name: string; productCount: number }[] };
      return (
        <ul key={key} className="flex flex-wrap gap-1.5" aria-label="Categories">
          {out.categories.map((c) => (
            <li key={c.slug}>
              <Link href={`/search?category=${encodeURIComponent(c.slug)}`}>
                <Badge variant="secondary" className="hover:bg-secondary/70">
                  {c.name} · {c.productCount}
                </Badge>
              </Link>
            </li>
          ))}
        </ul>
      );
    }

    case "getProductDetails": {
      if (running) return <ToolRunning key={key} label="Looking up the product…" />;
      const err = toolError(part, "Couldn't load that product.");
      if (err) return <ToolProblem key={key} message={err} />;
      const out = part.output as {
        product: Card & { description: string; images: string[]; tags: string[] };
        stock: { units: number; inStock: boolean; lowStock: boolean } | null;
      };
      const p = out.product;
      return (
        <article key={key} className="w-full overflow-hidden rounded-lg border bg-card">
          <div className="relative aspect-[4/3] bg-muted">
            <Thumb src={p.images[0] ?? null} alt={p.name} sizes="(max-width: 640px) 90vw, 400px" />
          </div>
          {p.images.length > 1 && (
            <ul className="flex gap-1.5 overflow-x-auto p-2 pb-0" aria-label="More images">
              {p.images.slice(1, 5).map((src, i) => (
                <li key={src} className="relative size-14 shrink-0 overflow-hidden rounded-md bg-muted">
                  <Image src={src} alt={`${p.name} view ${i + 2}`} fill sizes="56px" className="object-cover" />
                </li>
              ))}
            </ul>
          )}
          <div className="space-y-2 p-3">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-semibold leading-snug">{p.name}</h3>
              <span className="shrink-0 text-sm font-medium">
                {formatPrice(p.price, p.currency)}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="outline">{p.category}</Badge>
              {out.stock ? (
                <Badge variant={out.stock.inStock ? "secondary" : "destructive"}>
                  {!out.stock.inStock
                    ? "Out of stock"
                    : out.stock.lowStock
                      ? `Only ${out.stock.units} left`
                      : `${out.stock.units} in stock`}
                </Badge>
              ) : (
                <Badge variant="outline">Stock unavailable</Badge>
              )}
              {p.tags.slice(0, 4).map((t) => (
                <Badge key={t} variant="outline" className="font-normal">
                  {t}
                </Badge>
              ))}
            </div>
            <p className="text-sm text-muted-foreground">{p.description}</p>
            <Link
              href={`/products/${p.slug}`}
              className="inline-block text-sm font-medium underline underline-offset-4"
            >
              View product page
            </Link>
          </div>
        </article>
      );
    }

    case "returnOrder": {
      if (running) return <ToolRunning key={key} label="Filing your return…" />;
      const err = toolError(part, "The return couldn't be filed. Nothing was submitted.");
      if (err) return <ToolProblem key={key} message={err} />;
      const out = part.output as { orderId: string; itemCount: number };
      return (
        <ToolNote key={key} tone="success">
          <p className="font-medium">Return filed for order {out.orderId}</p>
          <p className="text-muted-foreground">
            {out.itemCount} item{out.itemCount === 1 ? "" : "s"} · being processed now. A decision is made shortly.
          </p>
        </ToolNote>
      );
    }
    default:
      return null;
  }
}
