import { resumeRunResponse } from "@/lib/chat-routes";

/** Resume (reconnect to) an existing shopping chat run after a drop/refresh. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return resumeRunResponse(request, (await params).id);
}
