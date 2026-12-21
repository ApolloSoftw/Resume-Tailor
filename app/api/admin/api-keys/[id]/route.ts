import { adminAccountForApiKey, apiKeyAccountName } from "@/lib/api-key";
import { canonicalApiKeyPurpose } from "@/lib/api-key-purpose";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

const MODEL_LIMIT = 120;
const VALUE_LIMIT = 2000;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const body = (await request.json()) as { purpose?: string; model?: string; value?: string; accountId?: string };
  const purpose = canonicalApiKeyPurpose(body.purpose ?? "");
  const model = body.model?.trim() ?? "";
  const value = body.value?.trim() ?? "";
  const accountId = body.accountId?.trim() ?? "";

  if (!purpose) {
    return NextResponse.json({ error: "Choose jobgather, resume, or QA." }, { status: 400 });
  }
  if (!model) {
    return NextResponse.json({ error: "Enter a model." }, { status: 400 });
  }
  if (model.length > MODEL_LIMIT) {
    return NextResponse.json({ error: "That model name is too long." }, { status: 400 });
  }
  if (value.length > VALUE_LIMIT) {
    return NextResponse.json({ error: "That API key is too long." }, { status: 400 });
  }

  const current = await prisma.apiKey.findUnique({ where: { id } });
  if (!current) {
    return NextResponse.json({ error: "That API key was not found." }, { status: 404 });
  }

  const nextAccountId = accountId || current.accountId;
  let accountName = "Shared";
  if (nextAccountId) {
    const account = await adminAccountForApiKey(nextAccountId);
    if (!account) {
      return NextResponse.json({ error: "Choose an admin account." }, { status: 400 });
    }
    accountName = apiKeyAccountName(account);
  }

  const rows = await prisma.apiKey.findMany({
    where: { accountId: nextAccountId },
    select: { id: true, purpose: true },
  });
  if (rows.some((row) => row.id !== id && canonicalApiKeyPurpose(row.purpose) === purpose)) {
    return NextResponse.json({ error: "That account already has an API key for this purpose." }, { status: 409 });
  }

  try {
    const updated = await prisma.apiKey.update({
      where: { id },
      data: {
        purpose,
        model,
        accountId: nextAccountId,
        ...(value ? { value } : {}),
      },
    });
    return NextResponse.json({
      key: {
        id: updated.id,
        purpose,
        model: updated.model,
        configured: updated.value.trim() !== "",
        accountId: updated.accountId,
        accountName,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "That API key was not found." }, { status: 404 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "That account already has an API key for this purpose." }, { status: 409 });
    }
    throw error;
  }
}
