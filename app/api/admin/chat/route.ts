import { isAdminRequest } from "@/lib/admin-guard";
import { startChatResponse } from "@/lib/chat-routes";
import { adminChatFlow } from "@/lib/workflows/admin-chat-flow";

export async function POST(request: Request) {
  if (!(await isAdminRequest())) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  return startChatResponse(request, adminChatFlow);
}
