/**
 * Durable shopping chat. Model calls and tool executions run as workflow
 * steps (retried, persisted), and the stream is resumable.
 */
import { WorkflowAgent, type ModelCallStreamPart } from "@ai-sdk/workflow";
import { convertToModelMessages, isStepCount, tool, type UIMessage } from "ai";
import { getWritable } from "workflow";
import { start } from "workflow/api";
import { z } from "zod";
import { MODEL, SHOPPING_INSTRUCTIONS } from "@/lib/agent";
import { shoppingTools } from "@/lib/tools";
import { checkReturnEligibilityStep, returnFlow } from "./return-flow";

// Not a step: it runs in workflow context so it can start a child workflow
// and answer immediately. The slow part (notify, pre-authorize, file, wait
// for the decision) keeps running in the background.
const returnOrder = tool({
  description:
    "File a return for a fulfilled order. Needs the order id and the customer's reason. Starts the return in the background and replies immediately.",
  inputSchema: z.object({
    orderId: z.string().trim().min(1).max(64),
    reason: z.string().trim().min(3).max(500),
  }),
  execute: async ({ orderId, reason }) => {
    const check = await checkReturnEligibilityStep({ orderId });
    if (!check.ok) return check;
    const run = await start(returnFlow, [{ orderId: check.order.id, reason, items: check.order.items }]);
    return {
      ok: true as const,
      orderId: check.order.id,
      itemCount: check.order.items.reduce((n, i) => n + i.quantity, 0),
      returnRunId: run.runId,
      status: "filed_processing" as const,
    };
  },
});

export async function chatFlow(messages: UIMessage[]) {
  "use workflow";

  const modelMessages = await convertToModelMessages(messages);
  const agent = new WorkflowAgent({
    model: MODEL,
    instructions: SHOPPING_INSTRUCTIONS,
    tools: { ...shoppingTools, returnOrder },
  });

  const result = await agent.stream({
    messages: modelMessages,
    writable: getWritable<ModelCallStreamPart>(),
    stopWhen: isStepCount(10),
  });
  return { messages: result.messages };
}
