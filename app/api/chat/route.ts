import { startChatResponse } from "@/lib/chat-routes";
import { chatFlow } from "@/lib/workflows/chat-flow";

export const POST = (request: Request) => startChatResponse(request, chatFlow);
