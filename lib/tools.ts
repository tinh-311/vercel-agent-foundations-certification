/**
 * Tools for both agents. Every `execute` is a workflow step ("use step"), so
 * it is retried automatically on transient failures and its result is
 * persisted. Permanent problems (4xx: missing record, bad input) are returned
 * as `{ ok: false, error }` so the model can explain them; transient problems
 * (network, 5xx, 429) are thrown so the workflow retries them.
 *
 * Nothing here ever returns env values; the API client keeps the bypass
 * secret server-side.
 */
import { tool } from "ai";
import { z } from "zod";
import {
  ApiRequestError,
  isPermanentApiError,
  getBackOfficeReturns,
  getBackOfficeSales,
  getBackOfficeStock,
  getBackOfficeSupportTickets,
  getCategories,
  getProductById,
  getProductStock,
  getProducts,
} from "./api";
import { appendMemoryFile, DATA_DIR, getAdminSandbox } from "./sandbox";
import type { Product } from "./types";

type ToolResult<T> = ({ ok: true } & T) | { ok: false; error: string };

async function guarded<T extends object>(
  fn: () => Promise<T>,
): Promise<ToolResult<T>> {
  try {
    return { ok: true, ...(await fn()) };
  } catch (err) {
    if (isPermanentApiError(err)) {
      return {
        ok: false,
        error:
          err.status === 404
            ? "No matching record was found."
            : `The store service rejected the request: ${err.message}`,
      };
    }
    throw err; // transient: let the workflow retry the step
  }
}

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?$/, "Use YYYY-MM-DD or an ISO 8601 datetime");

function toCard(p: Product) {
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    price: p.price,
    currency: p.currency,
    category: p.category,
    image: p.images[0] ?? null,
  };
}

// ---------------------------------------------------------------------------
// Catalog tools (shopping + admin)
// ---------------------------------------------------------------------------

async function searchProductsStep(input: {
  query?: string;
  category?: string;
  limit: number;
}) {
  "use step";
  return guarded(async () => {
    const products = await getProducts({
      search: input.query,
      category: input.category,
      limit: input.limit,
    });
    return {
      query: input.query ?? null,
      category: input.category ?? null,
      count: products.length,
      products: products.map(toCard),
    };
  });
}

async function getAllCategoriesStep() {
  "use step";
  return guarded(async () => {
    const categories = await getCategories();
    return { categories };
  });
}

async function getProductDetailsStep(input: { productId: string }) {
  "use step";
  return guarded(async () => {
    const [product, stock] = await Promise.all([
      getProductById(input.productId),
      getProductStock(input.productId).catch((err) => {
        // Stock is a nice-to-have; a missing/failed stock lookup must not hide
        // the product. Never report stock we could not read.
        if (err instanceof ApiRequestError && err.status >= 500) throw err;
        return null;
      }),
    ]);
    return {
      product: {
        ...toCard(product),
        description: product.description,
        images: product.images,
        tags: product.tags,
        featured: product.featured,
      },
      stock: stock
        ? { units: stock.stock, inStock: stock.inStock, lowStock: stock.lowStock }
        : null,
    };
  });
}

export const searchProducts = tool({
  description:
    "Search the product catalog by text and/or category. Omit both to browse the whole catalog. Returns product cards shown to the user in the chat.",
  inputSchema: z.object({
    query: z.string().trim().min(1).max(100).optional().describe("Free-text search"),
    category: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .optional()
      .describe("Category slug from getAllCategories"),
    limit: z.number().int().min(1).max(24).default(8),
  }),
  execute: searchProductsStep,
});

export const getAllCategories = tool({
  description: "List the store's current product categories (slug, name, product count).",
  inputSchema: z.object({}),
  execute: getAllCategoriesStep,
});

export const getProductDetails = tool({
  description:
    "Get the full details of one product (description, price, images, tags, live stock) by product id or slug.",
  inputSchema: z.object({
    productId: z.string().trim().min(1).max(100).describe("Product id or slug"),
  }),
  execute: getProductDetailsStep,
});

// ---------------------------------------------------------------------------
// Admin: back-office reads
// ---------------------------------------------------------------------------

async function getSupportTicketsStep(
  input: Parameters<typeof getBackOfficeSupportTickets>[0] = {},
) {
  "use step";
  return guarded(async () => {
    const { data, meta } = await getBackOfficeSupportTickets(input);
    return { tickets: data, meta };
  });
}

async function getReturnsHistoryStep(
  input: Parameters<typeof getBackOfficeReturns>[0] = {},
) {
  "use step";
  return guarded(async () => {
    const { data, meta } = await getBackOfficeReturns(input);
    return { returns: data, meta };
  });
}

async function getInventoryStockStep(
  input: Parameters<typeof getBackOfficeStock>[0] = {},
) {
  "use step";
  return guarded(async () => {
    const { data, meta } = await getBackOfficeStock(input);
    return { stock: data, meta };
  });
}

async function getSalesAnalyticsStep(
  input: Parameters<typeof getBackOfficeSales>[0] = {},
) {
  "use step";
  return guarded(async () => {
    const { data, meta } = await getBackOfficeSales(input);
    return { sales: data, meta };
  });
}

export const getSupportTickets = tool({
  description:
    "Read support tickets (read-only). Defaults to the last 30 days, 25 results. Money is not included.",
  inputSchema: z.object({
    from: isoDate.optional(),
    to: isoDate.optional(),
    status: z.enum(["open", "pending", "resolved", "closed"]).optional(),
    priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
    category: z
      .enum([
        "shipping",
        "returns",
        "product_quality",
        "sizing",
        "billing",
        "payment",
        "account",
        "other",
      ])
      .optional(),
    assignee: z.string().trim().min(1).max(50).optional(),
    limit: z.number().int().min(1).max(500).optional(),
  }),
  execute: getSupportTicketsStep,
});

export const getReturnsHistory = tool({
  description:
    "Read historical returns (read-only) with decision, refund amount (cents) and order info. Defaults to the last 30 days, 25 results.",
  inputSchema: z.object({
    from: isoDate.optional(),
    to: isoDate.optional(),
    status: z.enum(["pending", "processing", "completed"]).optional(),
    decision: z.enum(["approved", "rejected", "needs_info"]).optional(),
    limit: z.number().int().min(1).max(500).optional(),
  }),
  execute: getReturnsHistoryStep,
});

export const getInventoryStock = tool({
  description:
    "Read inventory stock levels (read-only), paginated. lowStock = 1-5 units; inStock = at least one unit.",
  inputSchema: z.object({
    productIds: z.array(z.string().trim().min(1)).max(100).optional(),
    lowStock: z.boolean().optional(),
    inStock: z.boolean().optional(),
    page: z.number().int().min(1).optional(),
    limit: z.number().int().min(1).max(200).optional(),
  }),
  execute: getInventoryStockStep,
});

export const getSalesAnalytics = tool({
  description:
    "Read sales per product for a date range (read-only): units sold, orders, revenue in cents, plus totals. Defaults to the last 30 days. Optionally filter to one product.",
  inputSchema: z.object({
    from: isoDate.optional(),
    to: isoDate.optional(),
    productId: z.string().trim().min(1).max(100).optional(),
  }),
  execute: getSalesAnalyticsStep,
});

// ---------------------------------------------------------------------------
// Admin: sandbox bash + memory
// ---------------------------------------------------------------------------

const datasetSchema = z.discriminatedUnion("source", [
  z.object({
    source: z.literal("sales"),
    from: isoDate.optional(),
    to: isoDate.optional(),
    productId: z.string().optional(),
  }),
  z.object({
    source: z.literal("returns"),
    from: isoDate.optional(),
    to: isoDate.optional(),
    status: z.enum(["pending", "processing", "completed"]).optional(),
    decision: z.enum(["approved", "rejected", "needs_info"]).optional(),
  }),
  z.object({
    source: z.literal("supportTickets"),
    from: isoDate.optional(),
    to: isoDate.optional(),
    status: z.enum(["open", "pending", "resolved", "closed"]).optional(),
    priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
  }),
  z.object({
    source: z.literal("stock"),
    lowStock: z.boolean().optional(),
    inStock: z.boolean().optional(),
  }),
  z.object({ source: z.literal("products") }),
]);
type Dataset = z.infer<typeof datasetSchema>;

async function fetchDataset(ds: Dataset): Promise<unknown[]> {
  switch (ds.source) {
    case "sales":
      return (await getBackOfficeSales(ds)).data;
    case "returns": {
      const { source: _s, ...p } = ds;
      return (await getBackOfficeReturns({ ...p, limit: 500 })).data;
    }
    case "supportTickets": {
      const { source: _s, ...p } = ds;
      return (await getBackOfficeSupportTickets({ ...p, limit: 500 })).data;
    }
    case "stock": {
      const rows: unknown[] = [];
      for (let page = 1; page <= 20; page++) {
        const { data, meta } = await getBackOfficeStock({
          lowStock: ds.lowStock,
          inStock: ds.inStock,
          page,
          limit: 200,
        });
        rows.push(...data);
        if (!meta.pagination.hasNextPage) break;
      }
      return rows;
    }
    case "products": {
      const rows: Product[] = [];
      for (let page = 1; page <= 20; page++) {
        const batch = await getProducts({ page, limit: 100 });
        rows.push(...batch);
        if (batch.length < 100) break;
      }
      return rows.map(({ images: _i, description: _d, ...rest }) => rest);
    }
  }
}

async function bashStep(input: {
  command: string;
  description: string;
  datasets?: Dataset[];
}) {
  "use step";
  const loaded: { file: string; rows: number }[] = [];
  try {
    const [sandbox, rowSets] = await Promise.all([
      getAdminSandbox(),
      Promise.all((input.datasets ?? []).map(fetchDataset)),
    ]);
    if (rowSets.length) {
      await sandbox.runCommand({ cmd: "mkdir", args: ["-p", DATA_DIR] });
      const files = input.datasets!.map((ds, i) => {
        const file = `${DATA_DIR}/${ds.source}.json`;
        loaded.push({ file, rows: rowSets[i].length });
        return { path: file, content: Buffer.from(JSON.stringify(rowSets[i])) };
      });
      await sandbox.writeFiles(files);
    }
    const result = await sandbox.runCommand({
      cmd: "bash",
      args: ["-lc", input.command],
      cwd: "/vercel/sandbox",
    });
    const [stdout, stderr] = await Promise.all([result.stdout(), result.stderr()]);
    const cap = (s: string) =>
      s.length > 20_000 ? `${s.slice(0, 20_000)}\n…[truncated]` : s;
    return {
      ok: result.exitCode === 0,
      exitCode: result.exitCode,
      stdout: cap(stdout),
      stderr: cap(stderr),
      datasets: loaded,
      ...(result.exitCode === 0
        ? {}
        : { error: `Command exited with code ${result.exitCode}.` }),
    };
  } catch (err) {
    if (isPermanentApiError(err)) {
      return {
        ok: false,
        exitCode: null,
        stdout: "",
        stderr: "",
        datasets: loaded,
        error: `Could not load data for the command: ${err.message}`,
      };
    }
    throw err;
  }
}

export const bash = tool({
  description:
    "Run a bash command in an isolated Vercel Sandbox (node, python3, jq are available). Use it for ALL calculations, aggregations and joins. The store data is NOT in the sandbox unless you request it in the separate 'datasets' parameter (NOT inside the command): each dataset is fetched server-side and written to /vercel/sandbox/data/<source>.json as a JSON array (sources: sales, returns, supportTickets, stock, products). Example call: { description: 'Return rate per product', datasets: [{source:'sales'},{source:'returns'}], command: \"node -e \\\"const s=require('/vercel/sandbox/data/sales.json');console.log(s.length)\\\"\" }. Row shapes: sales {productId, product:{name}, unitsSold, ordersCount, revenue}; returns {id, orderId, items:[{productId, quantity}], decision, refundAmount}; stock {productId, product:{name}, stock, lowStock}; products {id, name, price, category}. Money fields are integer cents.",
  inputSchema: z.object({
    description: z.string().trim().min(1).max(120).describe("Short human-readable purpose"),
    command: z.string().min(1).max(8000),
    datasets: z.array(datasetSchema).max(5).optional(),
  }),
  execute: bashStep,
});

async function saveMemoryStep(input: { category: string; note: string }) {
  "use step";
  const sandbox = await getAdminSandbox();
  const date = new Date().toISOString().slice(0, 10);
  await appendMemoryFile(sandbox, `- [${date}] (${input.category}) ${input.note.replace(/\s+/g, " ")}`);
  return { ok: true as const, saved: input.note };
}

export const saveMemory = tool({
  description:
    "Append one concise note to the persistent admin memory file (preferences, corrections, business context). It is reloaded at the start of every future conversation.",
  inputSchema: z.object({
    category: z.enum(["preference", "correction", "business_context"]),
    note: z.string().trim().min(3).max(500),
  }),
  execute: saveMemoryStep,
});

export const shoppingTools = { searchProducts, getAllCategories, getProductDetails };
export const adminTools = {
  searchProducts,
  getAllCategories,
  getSupportTickets,
  getReturnsHistory,
  getInventoryStock,
  getSalesAnalytics,
  bash,
  saveMemory,
};
