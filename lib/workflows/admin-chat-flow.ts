/**
 * Durable admin chat. Reads the memory file from the admin sandbox at the
 * start of every conversation turn and hands it to the agent.
 */
import { WorkflowAgent, type ModelCallStreamPart } from "@ai-sdk/workflow";
import { convertToModelMessages, isStepCount, type UIMessage } from "ai";
import { getWritable } from "workflow";
import { MODEL, buildAdminInstructions } from "@/lib/agent";
import { getAdminSandbox, readMemoryFile } from "@/lib/sandbox";
import { adminTools } from "@/lib/tools";

async function loadMemoryStep(): Promise<string | null> {
  "use step";
  try {
    return await readMemoryFile(await getAdminSandbox());
  } catch (err) {
    // A sandbox hiccup must not take the whole chat down; run without memory.
    console.error("[admin] could not load memory", err);
    return null;
  }
}

export async function adminChatFlow(messages: UIMessage[]) {
  "use workflow";

  const memory = await loadMemoryStep();
  const modelMessages = await convertToModelMessages(messages);
  const agent = new WorkflowAgent({
    model: MODEL,
    instructions: buildAdminInstructions(memory),
    tools: adminTools,
  });

  const result = await agent.stream({
    messages: modelMessages,
    writable: getWritable<ModelCallStreamPart>(),
    stopWhen: isStepCount(15),
  });
  return { messages: result.messages };
}
