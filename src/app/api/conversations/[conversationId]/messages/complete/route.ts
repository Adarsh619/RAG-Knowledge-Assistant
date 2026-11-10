import { getConversationContext } from "@/lib/conversations/context";
import { handleTurnCompletion } from "@/lib/conversations/handler";

export const runtime = "nodejs";
export async function POST(request: Request, { params }: { params: Promise<{ conversationId: string }> }) {
  return handleTurnCompletion(request, await getConversationContext(), (await params).conversationId);
}
