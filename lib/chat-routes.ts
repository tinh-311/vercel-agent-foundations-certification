import { createModelCallToUIChunkTransform } from "@ai-sdk/workflow";
import { createUIMessageStreamResponse, type UIMessage } from "ai";
import { getRun, start } from "workflow/api";
import { RUN_ID_HEADER } from "./chat-routes-shared";


/** POST handler body shared by the shopping and admin chat routes. */
export async function startChatResponse(
  request: Request,
  flow: (messages: UIMessage[]) => Promise<unknown>,
): Promise<Response> {
  let messages: UIMessage[];
  try {
    ({ messages } = (await request.json()) as { messages: UIMessage[] });
    if (!Array.isArray(messages) || messages.length === 0) throw new Error();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }
  const run = await start(flow, [messages]);
  return createUIMessageStreamResponse({
    stream: run.readable.pipeThrough(createModelCallToUIChunkTransform()),
    headers: { [RUN_ID_HEADER]: run.runId },
  });
}

/** GET handler body: reconnect to an existing run's stream. */
export async function resumeRunResponse(
  request: Request,
  runId: string,
): Promise<Response> {
  const startIndex = Number(
    new URL(request.url).searchParams.get("startIndex") ?? "0",
  );
  if (!Number.isSafeInteger(startIndex) || startIndex < 0) {
    return Response.json({ error: "Invalid startIndex" }, { status: 400 });
  }
  const run = getRun(runId);
  if (!(await run.exists)) {
    return Response.json({ error: "Run not found" }, { status: 404 });
  }
  return createUIMessageStreamResponse({
    stream: run
      .getReadable({ startIndex: 0 })
      .pipeThrough(createModelCallToUIChunkTransform({ uiStartIndex: startIndex })),
    headers: { [RUN_ID_HEADER]: runId },
  });
}
