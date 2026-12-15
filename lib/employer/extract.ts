import { jobsOnBoard } from "@/lib/employer/ats";
import { boardsForCompany, rememberBoard } from "@/lib/employer/boards";
import { careersLink, companySiteFromHtml, linksFromHtml, type FoundLink } from "@/lib/employer/html-extract";
import {
  boardFromUrl,
  cleanEmployerUrl,
  isCompanySite,
  isEmployerJobUrl,
  isJobPlatformUrl,
  uniqueEmployerJobs,
  type AtsBoard,
} from "@/lib/employer/links";
import { selectJobMatches, type MatchJob } from "@/lib/employer/match";
import { isPublicHttpUrl, safeFetch } from "@/lib/employer/network";
import { renderHostAllowed, renderPublicHtml } from "@/lib/employer/render";

export type EmployerCandidate = {
  url: string;
  title: string;
  company: string;
  location: string;
};

export type EmployerExtraction = {
  url: string;
  reviewRequired: boolean;
  reviewReason: string;
  candidates: EmployerCandidate[];
};

const NONE = "No employer application link was published. You can paste one.";
const MANY = "More than one employer posting matched. Choose one.";
const BLOCKED = "The job site blocked the public page. You can paste the employer application link.";

export function emptyExtraction(reason = NONE): EmployerExtraction {
  return { url: "", reviewRequired: true, reviewReason: reason, candidates: [] };
}

function chosen(url: string): EmployerExtraction {
  return { url, reviewRequired: false, reviewReason: "", candidates: [] };
}

function review(reason: string, candidates: EmployerCandidate[]): EmployerExtraction {
  return { url: "", reviewRequired: true, reviewReason: reason, candidates };
}

function candidatesFrom(urls: string[], title: string, company: string, location: string): EmployerCandidate[] {
  return urls.map((url) => ({ url, title, company, location }));
}

function addBoards(boards: AtsBoard[], links: FoundLink[]) {
  for (const link of links) {
    const board = boardFromUrl(link.url);
    if (!board) continue;
    if (boards.some((item) => item.provider === board.provider && item.boardId === board.boardId)) continue;
    boards.push(board);
  }
}

async function rememberBoards(company: string, boards: AtsBoard[]) {
  if (!company.trim()) return;
  for (const board of boards.slice(0, 5)) {
    await rememberBoard(company, board);
  }
}

async function resolveTracking(links: FoundLink[]) {
  const pending = links
    .filter((link) => isJobPlatformUrl(link.url) || (link.applyIntent && !isEmployerJobUrl(link.url, true)))
    .slice(0, 6);
  const resolved = await Promise.all(
    pending.map(async (link) => {
      const response = await safeFetch(link.url, { accept: "text/html", timeoutMs: 8000 });
      if (!response || response.blocked) return "";
      return response.finalUrl && response.finalUrl !== link.url ? response.finalUrl : "";
    }),
  );
  return resolved.filter(Boolean).map((url) => ({ url, applyIntent: true }));
}

async function readCompanyPages(website: string) {
  if (!isCompanySite(website) || !(await isPublicHttpUrl(website))) return [];
  const home = await safeFetch(website, { accept: "text/html", timeoutMs: 8000 });
  if (!home?.ok || home.blocked) return [];
  const pages = [home.body];
  const careers = careersLink(home.body, home.finalUrl || website);
  if (!careers) return pages;
  const next = await safeFetch(careers, { accept: "text/html", timeoutMs: 8000 });
  if (next?.ok && !next.blocked) pages.push(next.body);
  return pages;
}

export async function extractEmployerUrl(input: {
  pastedUrl: string;
  html: string;
  links: string[];
  title: string;
  company: string;
  location: string;
  description: string;
  companyWebsite: string;
  blocked: boolean;
}): Promise<EmployerExtraction> {
  const deadline = Date.now() + 22000;
  const remaining = () => deadline - Date.now();
  if (input.blocked && !input.html && input.links.length === 0) return emptyExtraction(BLOCKED);

  let links = linksFromHtml(input.html, input.pastedUrl, input.links);
  if (remaining() > 2000) links = links.concat(await resolveTracking(links));
  let decision = uniqueEmployerJobs(links);
  const boards: AtsBoard[] = [];
  addBoards(boards, links);

  if (decision.selected) {
    await rememberBoards(input.company, boards);
    return chosen(decision.selected);
  }
  if (decision.options.length > 1) {
    await rememberBoards(input.company, boards);
    return review(MANY, candidatesFrom(decision.options, input.title, input.company, input.location));
  }

  const website = input.companyWebsite || companySiteFromHtml(input.html, input.pastedUrl);
  if (website && remaining() > 4000) {
    const pages = await readCompanyPages(website);
    for (const page of pages) links = links.concat(linksFromHtml(page, website));
    addBoards(boards, links);
    decision = uniqueEmployerJobs(links);
    if (decision.selected) {
      await rememberBoards(input.company, boards);
      return chosen(decision.selected);
    }
    if (decision.options.length > 1) {
      await rememberBoards(input.company, boards);
      return review(MANY, candidatesFrom(decision.options, input.title, input.company, input.location));
    }
  }

  if (!input.blocked && renderHostAllowed(input.pastedUrl) && remaining() > 5000) {
    const rendered = await renderPublicHtml(input.pastedUrl);
    if (rendered) {
      links = links.concat(linksFromHtml(rendered, input.pastedUrl));
      if (remaining() > 2000) links = links.concat(await resolveTracking(linksFromHtml(rendered, input.pastedUrl)));
      addBoards(boards, links);
      decision = uniqueEmployerJobs(links);
      if (decision.selected) {
        await rememberBoards(input.company, boards);
        return chosen(decision.selected);
      }
      if (decision.options.length > 1) {
        await rememberBoards(input.company, boards);
        return review(MANY, candidatesFrom(decision.options, input.title, input.company, input.location));
      }
    }
  }

  const stored = input.company ? await boardsForCompany(input.company) : [];
  for (const board of stored) {
    if (!boards.some((item) => item.provider === board.provider && item.boardId === board.boardId)) boards.push(board);
  }
  if (!boards.length || remaining() < 1500) return emptyExtraction(input.blocked ? BLOCKED : NONE);

  const listings = await Promise.all(boards.slice(0, 3).map((board) => jobsOnBoard(board)));
  const jobs: MatchJob[] = listings.flat().map((job) => ({ ...job, company: input.company }));
  const matched = selectJobMatches(
    {
      title: input.title,
      location: input.location,
      description: input.description,
      requisitionId: "",
    },
    jobs,
  );
  if (matched.length === 1) {
    const board = boardFromUrl(matched[0].url);
    if (board) await rememberBoard(input.company, board);
    return chosen(matched[0].url);
  }
  if (matched.length > 1) {
    return review(
      MANY,
      matched.map((job) => ({
        url: job.url,
        title: job.title,
        company: input.company,
        location: job.location,
      })),
    );
  }
  return emptyExtraction(input.blocked ? BLOCKED : NONE);
}

export function cleanedEmployerUrl(raw: string) {
  const cleaned = cleanEmployerUrl(raw);
  return cleaned && isEmployerJobUrl(cleaned, true) && !isJobPlatformUrl(cleaned) ? cleaned : "";
}
