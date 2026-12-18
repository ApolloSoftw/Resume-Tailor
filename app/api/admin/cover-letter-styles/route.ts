import { createDocumentStyle } from "@/lib/document-style";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;
  return createDocumentStyle("cover-letter", auth, request);
}
