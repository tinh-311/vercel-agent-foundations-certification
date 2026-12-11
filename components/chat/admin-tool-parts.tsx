"use client";

import { Database, Terminal, BookmarkPlus } from "lucide-react";
import {
  isRunning,
  type ToolPartLike,
  toolError,
  ToolNote,
  ToolProblem,
  ToolRunning,
} from "./tool-status";
import { Badge } from "@/components/ui/badge";

const LABELS: Record<string, { running: string; done: string }> = {
  getSupportTickets: { running: "Reading support tickets…", done: "Support tickets" },
  getReturnsHistory: { running: "Reading returns history…", done: "Returns history" },
  getInventoryStock: { running: "Reading inventory…", done: "Inventory stock" },
  getSalesAnalytics: { running: "Reading sales analytics…", done: "Sales analytics" },
  searchProducts: { running: "Searching the catalog…", done: "Catalog search" },
  getAllCategories: { running: "Loading categories…", done: "Categories" },
};

function summarize(out: Record<string, unknown>): string {
  const meta = out.meta as
    | { count?: number; from?: string; to?: string; pagination?: { page: number; totalPages: number; total: number } }
    | undefined;
  const range = meta?.from && meta?.to ? ` · ${meta.from.slice(0, 10)} → ${meta.to.slice(0, 10)}` : "";
  if (meta?.pagination) {
    return `${(out.stock as unknown[]).length} of ${meta.pagination.total} products · page ${meta.pagination.page}/${meta.pagination.totalPages}`;
  }
  const list = (out.tickets ?? out.returns ?? out.sales ?? out.products ?? out.categories) as unknown[] | undefined;
  return `${list?.length ?? 0} result${list?.length === 1 ? "" : "s"}${range}`;
}

export function renderAdminToolPart(part: ToolPartLike, key: string) {
  const name = part.type.slice(5);
  const running = isRunning(part.state);

  if (name === "bash") {
    const input = (part.input ?? {}) as { description?: string; command?: string };
    const out = part.output as
      | { ok: boolean; exitCode: number | null; stdout: string; stderr: string; error?: string; datasets?: { file: string; rows: number }[] }
      | undefined;
    const failed = part.state === "output-error" || (out && !out.ok);
    return (
      <div key={key} className="w-full overflow-hidden rounded-lg border bg-card text-sm">
        <div className="flex items-center gap-2 border-b px-3 py-2">
          <Terminal className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate font-medium">
            {input.description ?? "Running a calculation"}
          </span>
          <Badge variant={failed ? "destructive" : "secondary"} role="status">
            {running ? "Running…" : failed ? "Failed" : "Done"}
          </Badge>
        </div>
        {input.command && (
          <details className="border-b">
            <summary className="cursor-pointer px-3 py-1.5 text-muted-foreground">Command</summary>
            <pre className="overflow-x-auto bg-muted/40 px-3 py-2 text-xs">$ {input.command}</pre>
          </details>
        )}
        {out?.datasets && out.datasets.length > 0 && (
          <p className="border-b px-3 py-1.5 text-xs text-muted-foreground">
            Loaded {out.datasets.map((d) => `${d.file.split("/").pop()} (${d.rows} rows)`).join(", ")}
          </p>
        )}
        {part.state === "output-error" && (
          <p className="px-3 py-2 text-destructive">{part.errorText ?? "The command could not run."}</p>
        )}
        {out && (
          <div className="space-y-1 px-3 py-2">
            {out.stdout && <pre className="max-h-64 overflow-auto whitespace-pre-wrap text-xs">{out.stdout}</pre>}
            {out.stderr && <pre className="max-h-40 overflow-auto whitespace-pre-wrap text-xs text-destructive">{out.stderr}</pre>}
            {out.error && <p className="text-destructive">{out.error}</p>}
            {!out.stdout && !out.stderr && !out.error && <p className="text-muted-foreground">No output.</p>}
          </div>
        )}
      </div>
    );
  }

  if (name === "saveMemory") {
    if (running) return <ToolRunning key={key} label="Saving to memory…" />;
    if (part.state === "output-error") return <ToolProblem key={key} message="Couldn't save that to memory." />;
    const out = part.output as { saved?: string };
    return (
      <ToolNote key={key} tone="success">
        <span className="flex items-center gap-1.5 font-medium">
          <BookmarkPlus className="size-3.5" aria-hidden="true" /> Saved to memory
        </span>
        <span className="text-muted-foreground">{out.saved}</span>
      </ToolNote>
    );
  }

  const label = LABELS[name];
  if (!label) return null;
  if (running) return <ToolRunning key={key} label={label.running} />;
  const out = part.output as ({ ok: boolean; error?: string } & Record<string, unknown>) | undefined;
  const err = toolError(part, "the lookup failed");
  if (err) return <ToolProblem key={key} message={`${label.done}: ${err}`} />;
  return (
    <div key={key} className="flex items-center gap-2 rounded-md border bg-muted/30 px-3 py-1.5 text-xs text-muted-foreground">
      <Database className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="font-medium text-foreground">{label.done}</span>
      <span>{out ? summarize(out) : ""}</span>
    </div>
  );
}
