import { adminAccountForApiKey, apiKeyAccountName } from "@/lib/api-key";
import { canonicalApiKeyPurpose } from "@/lib/api-key-purpose";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

const MODEL_LIMIT = 120;
const VALUE_LIMIT = 2000;

export async function POST(request: Request) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const body = (await request.json()) as { purpose?: string; model?: string; value?: string; accountId?: string };
  const purpose = canonicalApiKeyPurpose(body.purpose ?? "");
  const model = body.model?.trim() ?? "";
  const value = body.value?.trim() ?? "";
  const accountId = body.accountId?.trim() ?? "";

  if (!purpose) {
    return NextResponse.json({ error: "Choose jobgather, resume, or QA." }, { status: 400 });
  }
  if (!accountId) {
    return NextResponse.json({ error: "Choose an admin account." }, { status: 400 });
  }
  const account = await adminAccountForApiKey(accountId);
  if (!account) {
    return NextResponse.json({ error: "Choose an admin account." }, { status: 400 });
  }
  if (!model) {
    return NextResponse.json({ error: "Enter a model." }, { status: 400 });
  }
  if (model.length > MODEL_LIMIT) {
    return NextResponse.json({ error: "That model name is too long." }, { status: 400 });
  }
  if (!value) {
    return NextResponse.json({ error: "Enter an API key." }, { status: 400 });
  }
  if (value.length > VALUE_LIMIT) {
    return NextResponse.json({ error: "That API key is too long." }, { status: 400 });
  }

  const existing = await prisma.apiKey.findMany({
    where: { accountId },
    select: { purpose: true },
  });
  if (existing.some((row) => canonicalApiKeyPurpose(row.purpose) === purpose)) {
    return NextResponse.json({ error: "That account already has an API key for this purpose." }, { status: 409 });
  }

  const created = await prisma.apiKey.create({
    data: { purpose, model, value, profileId: "", accountId },
  });

  return NextResponse.json({
    key: {
      id: created.id,
      purpose,
      model: created.model,
      configured: true,
      accountId,
      accountName: apiKeyAccountName(account),
    },
  });
}
