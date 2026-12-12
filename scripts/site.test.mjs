import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";

const data = JSON.parse(await readFile("content.json", "utf8"));
const html = await readFile("dist/index.html", "utf8");
const projects = data.projects.flatMap(group => group.items);
const ids = ["about", "academics", "publications", "projects", "interests"];

test("The five navigation targets match the visible sections, in order", () => {
  assert.deepEqual([...html.matchAll(/<section id="([^"]+)"/g)].map(m => m[1]), ids);
  const nav = html.match(/<nav[^>]*>(.*?)<\/nav>/s)[1];
  assert.deepEqual([...nav.matchAll(/href="#([^"]+)"/g)].map(m => m[1]), ids);
  assert.ok(html.includes(data.profile.chineseName));
  assert.ok(html.includes("mailto:" + data.profile.email));
  assert.ok(html.includes(data.profile.github));
  assert.doesNotMatch(html, /tel:|student-work|Honors and Awards|<h2[^>]*>Skills|\+86[ -]?1\d{10}/i);
  assert.equal((html.match(/<dt>/g) || []).length, 3);
  assert.equal((html.match(/<article class="interest">/g) || []).length, 3);
});

test("Every publication has a venue, a PDF and one highlighted author", () => {
  const papers = [...html.matchAll(/<article class="paper">(.+?)<\/article>/gs)];
  assert.equal(papers.length, data.publications.length);
  for (const [i, [, body]] of papers.entries()) {
    const item = data.publications[i];
    assert.ok(body.includes(item.venue + " " + item.year));
    assert.ok(body.includes("CCF " + item.ccf));
    assert.ok(body.includes(item.status));
    assert.equal(body.split("<strong>" + data.profile.name + "</strong>").length, 2);
    const pdf = body.match(/<a href="([^"]+)" class="resource pdf-link"[^>]*>(.*?)<\/a>/s);
    assert.ok(pdf, item.title);
    assert.equal(pdf[1], item.pdf.href.startsWith("assets/") ? "./" + item.pdf.href : item.pdf.href);
    assert.match(pdf[2], /class="icon pdf".*PDF/s);
    assert.equal(pdf[2].includes('class="icon lock"'), Boolean(item.pdf.private));
    if (item.pdf.private) {
      assert.match(item.pdf.href, /^https:\/\/github\.com\/.+\/blob\//);
    }
  }
});

test("Projects and papers link to repositories, with restricted links identified", () => {
  assert.equal((html.match(/<article class="project">/g) || []).length, projects.length);
  for (const item of [...projects, ...data.publications]) {
    assert.match(item.repository.href, /^https:\/\/github\.com\/[^/]+\/[^/]+/);
    const link = html.split('href="' + item.repository.href + '"')[1]?.split("</a>")[0];
    assert.ok(link, item.title);
    assert.equal(link.includes("icon lock"), !!item.repository.private);
  }
});

test("Only referenced local files are deployed", async () => {
  const expected = new Set([...html.matchAll(/(?:href|src)="\.\/(assets\/[^"]+)"/g)].map(m => m[1]));
  const actual = new Set();
  async function inspect(dir) {
    for (const f of await readdir("dist/" + dir, { withFileTypes: true })) {
      const path = dir + "/" + f.name;
      if (f.isDirectory()) await inspect(path);
      else actual.add(path);
    }
  }
  await inspect("assets");
  assert.deepEqual(actual, expected);
  for (const file of actual) {
    assert.doesNotMatch(file, /\.(xlsx?|csv|zip|docx?)$/i);
    const bytes = await readFile("dist/" + file);
    if (file.endsWith(".pdf")) assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  }
});

test("Cards show domain, attribution, date, result and the right icon for each asset", () => {
  const cards = [...html.matchAll(/<article class="project">(.+?)<\/article>/gs)];
  for (const [i, [, card]] of cards.entries()) {
    const item = projects[i];
    for (const text of [item.domain, item.title, item.role, item.result, item.period, data.profile.name]) {
      assert.ok(text && card.includes(text.replaceAll("&", "&amp;")), item.title);
    }
    const resources = [item.repository, ...(item.links || [])];
    const anchors = [...card.matchAll(/<a href="([^"]+)" class="resource [^"]+"[^>]*>(.*?)<\/a>/gs)];
    assert.equal(anchors.length, resources.length);
    for (const [n, [, target, body]] of anchors.entries()) {
      const link = resources[n];
      assert.equal(target.replace(/^\.\//, ""), link.href);
      assert.ok(body.includes('href="#i-' + (link.icon || "github") + '"'));
      assert.equal(body.includes('class="icon lock"'), !!link.private);
    }
  }
  for (const [, key] of html.matchAll(/<use href="#([^"]+)"/g)) {
    assert.ok(html.includes('id="' + key + '"'), key);
  }
});
