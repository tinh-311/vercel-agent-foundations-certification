import { CheckCircle2, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

export interface ToolPartLike {
  type: string;
  state?: string;
  input?: unknown;
  output?: unknown;
  errorText?: string;
}

/** The failure message of a tool part (thrown error or `{ ok: false }` result), if any. */
export function toolError(part: ToolPartLike, fallback: string): string | null {
  if (part.state === "output-error") return part.errorText ?? fallback;
  const out = part.output as { ok?: boolean; error?: string } | undefined;
  return out && out.ok === false ? (out.error ?? fallback) : null;
}

export function isRunning(state?: string) {
  return state === "input-streaming" || state === "input-available";
}

export function ToolRunning({ label }: { label: string }) {
  return (
    <div
      role="status"
      className="flex items-center gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm text-muted-foreground"
    >
      <Spinner /> {label}
    </div>
  );
}

export function ToolProblem({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm"
    >
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

export function ToolNote({
  children,
  tone = "default",
}: {
  children: ReactNode;
  tone?: "default" | "success";
}) {
  return (
    <div
      className={cn(
        "flex items-start gap-2 rounded-md border px-3 py-2 text-sm",
        tone === "success" && "border-emerald-500/40 bg-emerald-500/5",
      )}
    >
      {tone === "success" && (
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden="true" />
      )}
      <div>{children}</div>
    </div>
  );
}
