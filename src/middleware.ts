import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    "/",
    "/chat/:path*",
    "/documents/:path*",
    "/account/:path*",
    "/settings/:path*",
    "/login",
    "/signup",
    "/api/chat",
    "/api/ai/status",
    "/api/conversations/:path*",
    "/api/account/:path*",
    "/api/documents/:path*",
  ],
};
