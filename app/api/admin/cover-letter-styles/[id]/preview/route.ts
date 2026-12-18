import { previewDocumentStyle } from "@/lib/document-style";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;
  const { id } = await context.params;
  return previewDocumentStyle("cover-letter", id);
}
