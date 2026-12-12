import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { chromium, webkit } from "playwright-core";

const channel = process.argv[2] || "chrome";
const data = JSON.parse(await readFile("content.json", "utf8"));
const server = createServer(async (req, res) => {
  const path = req.url.split("?")[0];
  const file = path === "/" ? "/index.html" : path;
  const types = { html: "text/html", svg: "image/svg+xml", jpg: "image/jpeg", png: "image/png", css: "text/css", js: "text/javascript" };
  try {
    if (file.includes("..") || !/^\/[\w.\/-]+$/.test(file)) throw Error("Invalid path");
    const bytes = await readFile("docs" + file);
    res.writeHead(200, {"Content-Type": types[file.split(".").pop()] || "application/octet-stream"});
    res.end(bytes);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const url = process.argv[3] || "http://127.0.0.1:" + server.address().port + "/";
let browser;
try {
  browser = channel === "webkit" ? await webkit.launch() : await chromium.launch({channel});
  console.log(process.platform, channel, browser.version());
  const errors = [];
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(9000);
  page.on("pageerror", e => errors.push(e.message));
  page.on("response", res => { if (res.status() >= 400) errors.push(res.url()); });
  // Do not modify the developer's clipboard or vibrate any attached hardware during tests.
  await page.addInitScript(() => {
    window.pulses = [];
    Object.defineProperty(navigator, "vibrate", {value: n => { window.pulses.push(n); return true; }});
    Object.defineProperty(navigator, "clipboard", {value: {
      async writeText(text) { window.copiedText = text; }
    }});
  });
  await page.goto(url);
  await page.waitForSelector("nav.ready");
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [[1920,1080],[1536,864],[1440,900],[1366,768],[1280,800],[1152,720],[1024,768],[960,680],[1280,720]]) {
    await page.setViewportSize({width,height});
    const report = await page.evaluate(async () => {
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const all = selector => [...document.querySelectorAll(selector)];
      const rect = el => el.getBoundingClientRect();
      const overflow = all("nav, nav a, .identity, .contacts, .advisor, h1, h2, h3, h4, h5, .resources, .project, .filters, .email-row, .metrics div, .authors, .meta")
        .filter(el => el.scrollWidth > el.clientWidth + 2)
        .map(el => el.textContent.trim().slice(0, 65));
      // Equal boxes alone miss old-style figures that extend below the baseline.
      const canvas = document.createElement("canvas").getContext("2d");
      const digits = all(".metrics dd span").flatMap(el => {
        const font = getComputedStyle(el);
        canvas.font = font.fontWeight + " " + font.fontSize + " " + font.fontFamily;
        return [...el.textContent.replace(/\D/g, "")].map(n => canvas.measureText(n));
      });
      const spread = key => {
        const values = digits.map(d => d[key]);
        return Math.max(...values) - Math.min(...values);
      };
      const tabs = all("nav a").map(rect);
      const projects = all(".project").map(rect);
      return {
        pageFits: all(".venue").every(el => rect(el).height < 42) &&
          all("main section").every(el => Math.abs(rect(el).width - rect(document.querySelector("main")).width) < 1) && document.documentElement.scrollWidth <= innerWidth,
        overflow, navFits: tabs.slice(1).every((r,i) => r.left > tabs[i].right + 2),
        digitTops: spread("actualBoundingBoxAscent"), digitBottoms: spread("actualBoundingBoxDescent"),
        metrics: new Set(all(".metrics dd span").map(el => Math.round(rect(el).top))).size,
        aligned: projects.every((r,i) => Math.abs(r.width - rect(document.querySelector("main")).width) < 1 &&
          (i === 0 || r.top >= projects[i-1].bottom)),
        icons: all(".resource svg").every(el => el.getBBox().width > 0),
        photo: document.querySelector(".portrait img").naturalWidth
      };
    });
    console.log(width, height, JSON.stringify(report));
    assert.equal(report.pageFits && report.navFits && report.aligned && report.icons && report.photo > 0, true);
    assert.deepEqual(report.overflow, []);
    assert.equal(report.metrics, 1);
    assert.ok(report.digitTops <= 2 && report.digitBottoms <= 2);
  }

  const active = id => page.waitForFunction(id => {
    if (id === "about") return document.querySelector(".brand").hasAttribute("aria-current") && document.querySelector(".marker").hidden;
    const tab = document.querySelector('nav [aria-current="location"]');
    if (tab?.hash !== "#" + id) return false;
    const a = tab.getBoundingClientRect();
    const b = document.querySelector(".marker").getBoundingClientRect();
    return Math.abs(a.left - b.left) < 2 && Math.abs(a.right - b.right) < 2;
  }, id);
  const tab = id => id === "about" ? page.locator(".brand") : page.locator('nav a[href="#' + id + '"]');
  for (const id of ["academics", "publications", "projects", "interests", "about"]) {
    await tab(id).focus();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(225);
    await active(id);
    const top = await page.locator("#" + id).evaluate(el => el.getBoundingClientRect().top);
    assert.ok(top >= 58 && top < 720, id + " is obscured or off-screen");
  }
  // Move within the sticky header without inducing an extra scroll into view.
  const target = await tab("interests").boundingBox();
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2);
  await page.waitForFunction(() => Math.abs(document.querySelector(".marker").getBoundingClientRect().left -
    document.querySelector('nav a[href="#interests"]').getBoundingClientRect().left) < 2);
  await page.mouse.move(3, 220);
  await active("about");
  await page.locator("button.copy").click();
  await page.waitForSelector(".copy.copied");
  assert.equal(await page.evaluate(() => window.copiedText), data.profile.email);
  assert.equal(await page.evaluate(() => window.pulses.length), 0);
  await page.evaluate(() => document.querySelector("#projects").scrollIntoView());
  await active("projects");
  const sizes = data.projects.map(g => g.items.length);
  const count = sizes.reduce((a, b) => a+b, 0);
  for (const i of [1,2,3,0]) {
    await page.locator(".filters button").nth(i).click();
    assert.equal(await page.locator(".project:visible").count(), i === 0 ? count : sizes[i-1]);
    assert.equal(await page.locator('.filters [aria-pressed="true"]').count(), 1);
  }
  await page.locator('.filters button[data-group="3"]').click();
  await tab("interests").click();
  await active("interests");
  await page.locator('.related a[href="#mvig"]').click();
  await active("projects");
  await page.waitForFunction(() => Math.abs(document.querySelector("#mvig").getBoundingClientRect().top - 90) < 3);
  assert.equal(await page.locator(".project:visible").count(), count);
  await page.locator("#mvig .permalink").click();
  await page.waitForSelector(".toast:not(:empty)");
  assert.equal(await page.evaluate(() => window.copiedText), url + "#mvig");
  await page.locator(".back").click();
  await active("about");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await tab("projects").click();
  await page.waitForFunction(() => Math.abs(document.querySelector("#projects").getBoundingClientRect().top - 90) < 3);
  await active("projects");
  assert.equal(await page.evaluate(() => window.pulses.at(-1)), 8);
  await page.locator("#mvig").hover();
  await page.waitForFunction(() => document.querySelector("#mvig").style.getPropertyValue("--x") !== "");
  assert.deepEqual(errors, []);
  const simple = await browser.newPage({javaScriptEnabled:false});
  await simple.goto(url);
  assert.equal(await simple.locator(".project:visible").count(), count);
  assert.equal(await simple.locator(".paper:visible").count(), data.publications.length);
  assert.equal(await simple.locator(".filters:visible").count(), 0);
  console.log("Desktop layout, keyboard navigation, scroll tracking, filtering, feedback and no-script checks passed.");
} finally {
  await browser?.close();
  server.close();
}
