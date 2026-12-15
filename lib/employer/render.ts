import { isPublicHttpUrl } from "@/lib/employer/network";

const RENDER_HOSTS = [
  "indeed.com",
  "ziprecruiter.com",
  "glassdoor.com",
  "linkedin.com",
  "dice.com",
  "monster.com",
  "simplyhired.com",
  "builtin.com",
];

let renderQueue: Promise<void> = Promise.resolve();

export function renderHostAllowed(url: string) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    return RENDER_HOSTS.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
  } catch {
    return false;
  }
}

export async function renderPublicHtml(url: string) {
  if (!(await isPublicHttpUrl(url))) return "";
  const run = renderQueue.then(() => renderOnce(url));
  renderQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function renderOnce(url: string) {
  const playwright = await import("playwright").catch(() => null);
  if (!playwright) return "";
  const browser = await playwright.chromium.launch({ headless: true }).catch(() => null);
  if (!browser) return "";
  try {
    const page = await browser.newPage({
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
    });
    await page.route("**/*", async (route) => {
      const target = route.request().url();
      if (!(await isPublicHttpUrl(target))) {
        await route.abort();
        return;
      }
      await route.continue();
    });
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 10000 });
    await new Promise((resolve) => setTimeout(resolve, 1200));
    return await page.content();
  } catch {
    return "";
  } finally {
    await browser.close();
  }
}
