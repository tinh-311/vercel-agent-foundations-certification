import { isAdminRequest } from "@/lib/admin-guard";
import { resumeRunResponse } from "@/lib/chat-routes";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAdminRequest())) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  return resumeRunResponse(request, (await params).id);
}
