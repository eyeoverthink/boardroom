// UI control plane — the team's hands and eyes over any web surface.
// One persistent headless browser, playwright-recorded: every driven session
// is footage. Endpoints are deliberately primitive — click/type/scroll/see —
// because agents compose primitives into behavior; nothing here is smart.
import { chromium } from "playwright";
import { mkdir, readdir } from "node:fs/promises";
import { rename } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const mediaDir = join(root, "board", "media");
await mkdir(mediaDir, { recursive: true });

let browser = null;
let context = null;
let page = null;
let recording = false;
let recordingStarted = null;
const FACTORY = process.env.FACTORY_URL || "http://127.0.0.1:4387/";

async function ensurePage(fresh = false) {
  if (browser && page && !fresh) return page;
  if (!browser) browser = await chromium.launch({ headless: true });
  if (context) await context.close().catch(() => {});
  context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: mediaDir, size: { width: 1440, height: 900 } },
  });
  page = await context.newPage();
  recording = true;
  recordingStarted = new Date();
  await page.goto(FACTORY, { waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => {});
  return page;
}

async function domSummary(pg) {
  return pg.evaluate(() => {
    const els = [...document.querySelectorAll("button, a, input, textarea, select, [role=button]")];
    return els
      .map((e, i) => {
        const r = e.getBoundingClientRect();
        if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.right < 0) return null;
        return {
          i,
          tag: e.tagName.toLowerCase(),
          text: (e.textContent || e.value || e.placeholder || "").trim().slice(0, 60),
          x: Math.round(r.x + r.width / 2),
          y: Math.round(r.y + r.height / 2),
        };
      })
      .filter(Boolean)
      .slice(0, 120);
  });
}

// actions are composable primitives; each returns a compact result, never throws past the boundary
async function act(body) {
  const pg = await ensurePage();
  const a = body.action;
  try {
    switch (a) {
      case "goto": {
        const url = body.path && body.path.startsWith("http") ? body.path : FACTORY.replace(/\/$/, "") + (body.path || "/");
        await pg.goto(url, { waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => {});
        return { ok: true, url: pg.url() };
      }
      case "click": {
        if (body.text) {
          await pg.locator(`button:has-text("${body.text}"), a:has-text("${body.text}")`).first().click({ timeout: 4000 });
          return { ok: true, clicked: body.text };
        }
        if (body.selector) {
          await pg.locator(body.selector).first().click({ timeout: 4000 });
          return { ok: true, clicked: body.selector };
        }
        if (body.x != null && body.y != null) {
          await pg.mouse.click(body.x, body.y);
          return { ok: true, clicked: [body.x, body.y] };
        }
        return { ok: false, error: "click needs text, selector, or x/y" };
      }
      case "type": {
        if (!body.selector && body.text == null) return { ok: false, error: "type needs selector and text" };
        if (body.selector) await pg.locator(body.selector).first().fill(String(body.text ?? ""), { timeout: 4000 });
        else await pg.keyboard.type(String(body.text ?? ""), { delay: 30 });
        return { ok: true };
      }
      case "press": {
        await pg.keyboard.press(body.key || "Enter");
        return { ok: true };
      }
      case "scroll": {
        await pg.mouse.wheel(body.dx || 0, body.dy ?? 400);
        return { ok: true };
      }
      case "hover": {
        if (body.text) await pg.locator(`text=${body.text}`).first().hover({ timeout: 3000 });
        else if (body.x != null) await pg.mouse.move(body.x, body.y || 0);
        return { ok: true };
      }
      case "wait": {
        await pg.waitForTimeout(Math.min(body.ms || 1000, 10000));
        return { ok: true };
      }
      case "dom": {
        return { ok: true, elements: await domSummary(pg), url: pg.url(), title: await pg.title() };
      }
      default:
        return { ok: false, error: `unknown action ${a}` };
    }
  } catch (e) {
    return { ok: false, error: String(e).slice(0, 200), url: pg.url() };
  }
}

async function screenshot() {
  const pg = await ensurePage();
  return pg.screenshot({ type: "jpeg", quality: 70 });
}

async function stopRecording() {
  if (!context) return { ok: false, error: "no recording in progress" };
  const before = new Set(await readdir(mediaDir).catch(() => []));
  const started = recordingStarted;
  await context.close().catch(() => {});
  context = null;
  page = null;
  recording = false;
  // playwright finalizes video asynchronously after close; wait for it to settle
  let fresh = [];
  for (let i = 0; i < 10 && !fresh.length; i++) {
    await new Promise((r) => setTimeout(r, 400));
    const after = await readdir(mediaDir).catch(() => []);
    fresh = after.filter((f) => !before.has(f) && f.endsWith(".webm"));
    if (!fresh.length && before.size) {
      // the file may have existed mid-write before close: take the newest webm instead
      const all = after.filter((f) => f.endsWith(".webm"));
      if (i >= 4 && all.length) fresh = [all.sort().reverse()[0]];
    }
  }
  if (fresh.length) {
    const stamp = (started || new Date()).toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const name = `session-${stamp}.webm`;
    await rename(join(mediaDir, fresh[0]), join(mediaDir, name)).catch(() => {});
    return { ok: true, file: name };
  }
  return { ok: true, file: fresh[0] || null, note: "video finalizes on close" };
}

export const controlPlane = { act, screenshot, stopRecording, ensurePage, status: () => ({ recording, up: !!page, started: recordingStarted }) };
