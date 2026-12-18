import { deleteDocumentStyle, updateDocumentStyle } from "@/lib/document-style";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;
  const { id } = await context.params;
  return updateDocumentStyle("cover-letter", auth, id, request);
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;
  const { id } = await context.params;
  return deleteDocumentStyle("cover-letter", id);
}
