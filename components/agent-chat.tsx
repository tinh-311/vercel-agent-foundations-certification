"use client";

/** Storefront shopping chat (durable workflow agent, AI Elements UI). */
import { DurableChat } from "@/components/chat/durable-chat";
import { renderShoppingToolPart } from "@/components/chat/shopping-tool-parts";

export function AgentChat() {
  return (
    <DurableChat
      api="/api/chat"
      storageKey="ship-shop:shopping-chat"
      placeholder="Ask about products or returns"
      emptyTitle="How can I help?"
      emptyDescription="Find products, get details, or start a return."
      suggestions={[
        "What categories do you have?",
        "Show me hoodies",
        "I'd like to return an order",
      ]}
      renderToolPart={renderShoppingToolPart}
    />
  );
}
