import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";

const data = JSON.parse(await readFile("content.json", "utf8"));
const html = await readFile("docs/index.html", "utf8");
const projects = data.projects.flatMap(group => group.items);
const ids = ["about", "academics", "publications", "projects", "interests"];

test("Four icon tabs follow the profile and About Me", () => {
  assert.deepEqual([...html.matchAll(/<section id="([^"]+)"/g)].map(m => m[1]), ids);
  const nav = html.match(/<nav[^>]*>(.*?)<\/nav>/s)[1];
  assert.deepEqual([...nav.matchAll(/<a href="#([^"]+)"/g)].map(m => m[1]), ids.slice(1));
  assert.equal(nav.match(/<svg /g).length, 4);
  assert.equal(html.match(/class="course"/g).length, projects.filter(p => p.courseCode).length);
  assert.ok(html.includes(data.profile.chineseName));
  assert.ok(html.includes("mailto:" + data.profile.email));
  assert.ok(html.includes(data.profile.github));
  assert.doesNotMatch(html, /tel:|student-work|Honors and Awards|<h2[^>]*>Skills|\+86[ -]?1\d{10}/i);
  assert.doesNotMatch(html, /<aside|Access required for locked links/);
  assert.equal(projects.filter(p => p.role === "Solo project").length, projects.length);
  assert.ok(html.includes('href="https://orcid.org/0009-0007-2540-9602"'));
  assert.doesNotMatch(html.replace(/<[^>]+>/g, ""), /·|MVIG|PRP|Labs &|Final project/);
  assert.doesNotMatch(html, /class="waves"|my-orcid/);
  assert.deepEqual(projects.filter(p => p.courseCode === "EE0503").map(p => p.id), ["aerial-tracking", "geollm"]);
  assert.deepEqual(projects.filter(p => p.courseCode === "CS3316").map(p => p.id), ["stacking"]);
  assert.doesNotMatch(html, /NIS1336|schedule-management|Linux Calendar Manager/);
  assert.equal((html.match(/class="advisor"/g) || []).length, 3);
  assert.equal((html.match(/<dl class="metrics">.*?<\/dl>/s)[0].match(/<dt>/g) || []).length, 3);
  assert.equal((html.match(/<article class="interest">/g) || []).length, 4);
});

test("The profile, single P and links between sections are consistent", async () => {
  const mark = html.match(/rel="icon"[^>]+href="([^"]+)"/)[1];
  assert.ok(html.includes('src="' + mark + '" alt="P"'));
  assert.match(await readFile("docs/assets/monogram.svg", "utf8"), /aria-label="P"/);
  for (const key of ["school", "university", "role", "location"]) {
    assert.ok(html.split('<section id="about"')[0].includes(data.profile[key]));
  }
  const targets = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(targets).size, targets.length);
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(targets.includes(id), id);
  const security = data.researchInterests.find(item => item.title === "Information Security");
  assert.deepEqual(new Set(security.related.map(([id]) => id)),
    new Set(data.publications.filter(p => p.ccf === "C").map(p => p.id)));
});

test("Every publication has a venue, a manuscript and one highlighted author", () => {
  const papers = [...html.matchAll(/<article class="paper" id="[^"]+">(.+?)<\/article>/gs)];
  assert.equal(papers.length, data.publications.length);
  for (const [i, [, body]] of papers.entries()) {
    const item = data.publications[i];
    assert.ok(body.includes(item.venue + " " + item.year));
    assert.ok(body.includes("CCF-" + item.ccf));
    assert.ok(body.includes(item.status));
    assert.equal(body.split("<strong>" + data.profile.name + "</strong>").length, 2);
    if (item.source) {
      assert.ok(item.source.private && body.includes(item.source.href) && body.includes("Manuscript source"));
      assert.doesNotMatch(body, /class="resource pdf-link"/);
      continue;
    }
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
  assert.equal((html.match(/<article class="project" id="[^"]+">/g) || []).length, projects.length);
  for (const item of [...projects, ...data.publications]) {
    if (item.doi) {
      assert.ok(html.includes('href="https://doi.org/' + item.doi + '"'));
      continue;
    }
    assert.match(item.repository.href, /^https:\/\/github\.com\/[^/]+\/[^/]+/);
    const link = html.split('href="' + item.repository.href + '"')[1]?.split("</a>")[0];
    assert.ok(link, item.title);
    assert.equal(link.includes("icon lock"), !!item.repository.private);
  }
});

test("Only referenced local files are deployed", async () => {
  const expected = new Set([...html.matchAll(/(?:href|src)="\.\/(assets\/[^"?]+)(?:\?[^"]*)?"/g)].map(m => m[1]));
  const actual = new Set();
  async function inspect(dir) {
    for (const f of await readdir("docs/" + dir, { withFileTypes: true })) {
      const path = dir + "/" + f.name;
      if (f.isDirectory()) await inspect(path);
      else actual.add(path);
    }
  }
  await inspect("assets");
  assert.deepEqual(actual, expected);
  for (const file of actual) {
    assert.doesNotMatch(file, /\.(xlsx?|csv|zip|docx?)$/i);
    const bytes = await readFile("docs/" + file);
    if (file.endsWith(".pdf")) assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  }
});

test("Cards show domain, attribution, date, technical tags and the right icon for each asset", () => {
  const cards = [...html.matchAll(/<article class="project" id="([^"]+)">(.+?)<\/article>/gs)];
  for (const [, id, card] of cards) {
    const item = projects.find(p => p.id === id);
    for (const text of [item.domain, item.title, item.role === 'Solo project' ? 'Independent work by' : item.role.toLowerCase(), ...item.tags, item.period, data.profile.name]) {
      const rendered = card.replaceAll("<sub>0.5</sub>", "₀.₅").replaceAll("<sub>0</sub>", "₀");
      assert.ok(text && rendered.includes(text.replaceAll("&", "&amp;")), item.title);
    }
    assert.ok(card.includes('class="icon calendar"') && card.includes(`</svg>${item.period}</span>`));
    if (item.advisor) assert.ok(card.includes("<strong>" + item.advisor + "</strong>"));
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

test("The published NetFlow article has one citation and public resources", async () => {
  const doi = "10.1016/j.jisa.2026.104752";
  assert.equal(data.publications.filter(p => p.doi === doi).length, 1);
  const body = html.split('id="netflow">')[1].split("</article>")[0];
  for (const text of ["Accepted", "March 2027", "Article 104752", "105", "10.17632/cnv4m8g6nj.1", "BibTeX", "2027-02-03"]) assert.ok(body.includes(text));
  assert.doesNotMatch(body, /icon lock|Published online/);
  assert.ok((await readFile("docs/assets/papers/Pang2027NetFlow.bib","utf8")).includes(doi));
});

test("Independent projects link to papers in submission order", () => {
  assert.doesNotMatch(html.replace(/<[^>]*>/g, ""), /Goertek|Phase [1-8]/i);
  const dates = data.publications.map(p => p.submitted);
  assert.deepEqual(dates, [...dates].sort().reverse());
  for (const paper of data.publications) {
    assert.equal(projects.filter(p => p.paper === paper.id).length, 1);
  }
  assert.ok(projects.every(p => p.tags.length >= 3));
});

test("Numeric dates, two paper states and global project chronology", () => {
  for (const p of data.publications) assert.ok(["Accepted", "Processing"].includes(p.status));
  const cards = [...html.matchAll(/<article class="project" id="([^"]+)">/g)];
  const keys = cards.map(([, id]) => {
    const [start, end = start] = projects.find(p => p.id === id).period.split(" – ");
    assert.ok(end === "Present" || end >= start);
    return [end, start].join("/");
  });
  assert.deepEqual(keys, [...keys].sort().reverse());
  assert.equal((html.match(/class="icon calendar"/g) || []).length, projects.length + data.publications.length);
  assert.doesNotMatch(html, /Submitted |Online status confirmed|Under Review/);
});

test("Accepted papers and course projects use public resources", () => {
  const accepted = data.publications.filter(p => p.status === "Accepted");
  const open = projects.filter(item => item.courseCode || accepted.some(p => p.id === item.paper));
  for (const item of [...accepted, ...open]) {
    assert.ok(item.repository?.href);
    for (const link of [item.repository, item.pdf, item.source, ...(item.links || [])]) {
      assert.ok(!link?.private, item.title);
    }
  }
  for (const item of projects) {
    assert.match(item.period, /^\d{4}-(0[1-9]|1[0-2])( – (Present|\d{4}-(0[1-9]|1[0-2])))?$/);
  }
});

test("Papers and their projects share technical tags and repository access", () => {
  for (const item of projects) {
    assert.equal(new Set(item.tags).size, item.tags.length);
    if (!item.paper) continue;
    const paper = data.publications.find(p => p.id === item.paper);
    assert.deepEqual(item.repository, paper.repository);
    const tags = id => html.split(`id="${id}">`)[1].split("</article>")[0].match(/<ul class="tags".*?<\/ul>/)[0];
    assert.equal(tags(paper.id), tags(item.id));
  }
});
