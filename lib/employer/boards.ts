import { boardFromUrl, type AtsBoard } from "@/lib/employer/links";
import { prisma } from "@/lib/prisma";

export function companyKey(name: string) {
  return name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\b(incorporated|inc|llc|ltd|corp|corporation|co|company|gmbh|plc)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export async function boardsForCompany(companyName: string): Promise<AtsBoard[]> {
  const key = companyKey(companyName);
  if (!key) return [];
  try {
    const rows = await prisma.companyBoard.findMany({
      where: { companyKey: key },
      orderBy: { updatedAt: "desc" },
      take: 5,
    });
    return rows.flatMap((row) => {
      const provider = row.provider;
      if (provider !== "greenhouse" && provider !== "lever" && provider !== "ashby") return [];
      if (!/^[a-z0-9][a-z0-9_-]{0,80}$/.test(row.boardId)) return [];
      const apiBase =
        provider === "greenhouse"
          ? "https://boards-api.greenhouse.io"
          : provider === "lever"
            ? "https://api.lever.co"
            : "https://api.ashbyhq.com";
      return [{ provider, boardId: row.boardId, apiBase }];
    });
  } catch {
    return [];
  }
}

export async function rememberBoard(companyName: string, board: AtsBoard) {
  const key = companyKey(companyName);
  if (!key || !board.boardId) return;
  try {
    await prisma.companyBoard.upsert({
      where: {
        companyKey_provider_boardId: {
          companyKey: key,
          provider: board.provider,
          boardId: board.boardId,
        },
      },
      create: {
        companyKey: key,
        companyName: companyName.trim(),
        provider: board.provider,
        boardId: board.boardId,
      },
      update: { companyName: companyName.trim() },
    });
  } catch {
    return;
  }
}

export async function rememberBoardFromEmployerUrl(companyName: string, url: string) {
  const board = boardFromUrl(url);
  if (!board) return;
  await rememberBoard(companyName, board);
}
