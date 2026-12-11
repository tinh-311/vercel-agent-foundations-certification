"use client";

/** Employee-facing admin chat: back-office tools, sandbox computation, memory. */
import { renderAdminToolPart } from "@/components/chat/admin-tool-parts";
import { DurableChat } from "@/components/chat/durable-chat";

export function AdminAgentChat() {
  return (
    <DurableChat
      api="/api/admin/chat"
      storageKey="ship-shop:admin-chat"
      placeholder="Ask the admin agent…"
      emptyTitle="Store operations"
      emptyDescription="Ask about support tickets, returns, inventory or sales. Tell me preferences and I'll remember them."
      suggestions={[
        "Show me low-stock items",
        "What were yesterday's top sellers?",
        "Summarize this week's revenue",
        "Which products have the highest return rate?",
        "Which top sellers are low on stock?",
      ]}
      renderToolPart={renderAdminToolPart}
    />
  );
}
