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
    assert.match(body, />[^<]*PDF<svg/);
    if (item.pdf.private) {
      assert.match(item.pdf.href, /^https:\/\/github\.com\/.+\/blob\//);
      assert.match(body, /PDF<svg[^>]+class="icon lock"/);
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
