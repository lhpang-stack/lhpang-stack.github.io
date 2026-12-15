import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = resolve(root, "docs");
const data = JSON.parse(await readFile(resolve(root, "content.json"), "utf8"));
const { site, profile, about, sectionTitles, venues } = data;

const escapeHtml = (value = "") => String(value)
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;").replaceAll("'", "&#039;");

const assets = new Set();
function href(value) {
  if (/^assets\/[a-zA-Z0-9][a-zA-Z0-9_./-]*$/.test(value) && !value.includes("..")) {
    if (!statSync(resolve(root, value), { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`Missing asset: ${value}`);
    }
    assets.add(value);
    return "./" + value;
  }
  if (/^https:\/\/[^\s]+$/.test(value) && new URL(value).hostname) return escapeHtml(value);
  throw new Error(`Invalid URL or asset path: ${value}`);
}

const icons = JSON.parse(await readFile(resolve(root, "src/icons.json"), "utf8"));
const icon = key => {
  if (!Object.hasOwn(icons, key)) throw new Error(`Unknown icon: ${key}`);
  return `<svg aria-hidden="true" class="icon ${key}" viewBox="0 0 24 24"><use href="#i-${key}"/></svg>`;
};
const sprite = Object.entries(icons).map(([key, shape]) =>
  `<symbol viewBox="0 0 24 24" id="i-${key}">${shape}</symbol>`).join("");
const external = 'target="_blank" rel="noopener noreferrer"';
const email = "mailto:" + escapeHtml(profile.email);
const name = escapeHtml(profile.name);
const zh = escapeHtml(profile.chineseName);

function resource(link, label, title, fallback) {
  const text = link.label || label;
  const type = link.icon || fallback || "external";
  const restricted = link.private ? " (requires repository access)" : "";
  const accessible = escapeHtml(`${text} — ${title}${restricted}`);
  const expiry = link.expires ? ` hidden data-expires="${escapeHtml(link.expires)}"` : "";
  return `<a href="${href(link.href)}" class="resource ${type}-link" ${external}${expiry} aria-label="${accessible}" title="${accessible}">${icon(type)}${escapeHtml(text)}${link.private ? icon("lock") : ""}</a>`;
}

function resources(item, paper = false) {
  if (!item.doi && !/^https:\/\/github\.com\/[^/]+\/[^/]+/.test(item.repository?.href)) {
    throw new Error(`Missing GitHub repository for ${item.title}`);
  }
  const parts = [];
  if (item.doi) parts.push(resource({href: "https://doi.org/" + item.doi}, "Paper", item.title, "book"));
  if (paper) parts.push(resource(item.pdf || item.source, "PDF", item.title, "pdf"));
  if (item.repository) parts.push(resource(item.repository, "GitHub", item.title, "github"));
  for (const link of item.links || []) parts.push(resource(link, link.label, item.title));
  return `<div class="resources">${parts.join("")}</div>`;
}

const entries = [...data.publications, ...data.projects.flatMap(group => group.items)];
const idsByEntry = new Set();
for (const entry of entries) {
  if (!/^[a-z][a-z0-9-]*$/.test(entry.id || "") || idsByEntry.has(entry.id) || Object.hasOwn(sectionTitles, entry.id)) {
    throw new Error(`Missing or duplicate entry ID: ${entry.title}`);
  }
  idsByEntry.add(entry.id);
}
function permalink(item) {
  return `<a class="permalink" href="#${item.id}" title="Link to this entry" aria-label="Link to ${escapeHtml(item.title)}">${icon("link")}</a>`;
}
function related(item) {
  const links = (item.related || []).map(([id, title]) => {
    if (!idsByEntry.has(id)) throw new Error("Unknown reference: " + id);
    return `<a href="#${id}">${icon("return")}${escapeHtml(title)}</a>`;
  });
  return links.length ? `<div class="related">${links.join("")}</div>` : "";
}
function publication(item) {
  const { title, authors, venue, year, ccf, status, submitted } = item;
  if (!title || !authors.includes(profile.name) || !venues[venue] || !Number.isInteger(year)
      || !["A", "B", "C"].includes(ccf) || !status || !(item.pdf || item.source)?.href) {
    throw new Error(`Incomplete publication: ${title}`);
  }
  const names = authors.map((author, index) => {
    const label = author === profile.name
      ? `<strong>${escapeHtml(author)}</strong>` : escapeHtml(author);
    return `<span>${label}${index < authors.length - 1 ? "," : ""}</span>`;
  }).join(" ");
  const when = item.confirmed || submitted;
  const date = when ? new Date(when).toLocaleDateString("en-US", {
    timeZone: "UTC", month: "short", day: "numeric", year: "numeric"
  }) : "";
  const state = ["Accepted", "Published", "Published online"].includes(status) ? "confirmed" : status === "Under Review" ? "review" : "pending";
  return `<article class="paper" id="${item.id}">
    <div class="meta">
      <b class="venue">${escapeHtml(venue)} ${year}<span class="rank">CCF-${ccf}</span></b>
      <span class="status ${state}">${escapeHtml(status)}</span>
      ${date ? `<time datetime="${escapeHtml(when)}">${icon("calendar")}${item.confirmed ? "Online status confirmed" : "Submitted"} ${date}</time>` : ""}
    </div>
    <h3>${escapeHtml(title)}${permalink(item)}</h3>
    <p class="authors">${names}${authors.length === 1 ? '<span class="sole">(sole author)</span>' : ""}</p>
    <p class="outlet">${escapeHtml(venues[venue])}${item.doi ? `, <strong>${escapeHtml(item.volume)}</strong> (${escapeHtml(item.month)} ${year}), Article ${escapeHtml(item.article)}` : ""}</p>
    ${item.phase ? `<a class="related" href="#alert-review">Goertek Scholars Program, Phase ${item.phase}</a>` : ""}
    ${resources(item, true)}
  </article>`;
}

function stage([label, summary]) {
  const paper = data.publications.find(p => p.phase && label === "Phase " + p.phase);
  const detail = paper ? `<a href="#${paper.id}">${escapeHtml(summary)}</a> (${escapeHtml(paper.venue)}, ${escapeHtml(paper.status)})` : escapeHtml(summary);
  return `<div><dt>${escapeHtml(label)}</dt><dd>${detail}</dd></div>`;
}

function project(item, course = false) {
  for (const key of ["title", "domain", "role", "description", ...(course ? [] : ["period"]), ...(item.stages ? [] : ["result"])]) {
    if (!item[key]) throw new Error(`Project missing ${key}: ${item.title}`);
  }
  const heading = course ? "h5" : "h4";
  const credit = item.role === "Solo project"
    ? `Independent work by <strong>${name}</strong>`
    : `<strong>${name}</strong> (${escapeHtml(item.role.toLowerCase())})`;
  return `<article class="project" id="${item.id}">
    <div class="meta">
      <b>${icon(item.glyph || "stack")}${escapeHtml(item.domain)}</b>
      ${course ? "" : `<span class="period">${icon("calendar")}${escapeHtml(item.period)}</span>`}
    </div>
    <${heading} class="project-title">${escapeHtml(item.title)}${permalink(item)}</${heading}>
    <p class="credit">${credit}</p>
    ${!course && item.context ? `<p class="context">${escapeHtml(item.context)}</p>` : ""}
    ${item.advisor ? `<p class="advisor">${icon("cap")}<span>Advised by <strong>${escapeHtml(item.advisor)}</strong></span></p>` : ""}
    <p class="description">${escapeHtml(item.description)}</p>
    ${item.stages ? `<dl class="stages">${item.stages.map(stage).join("")}</dl>` :
    `<p class="result">${icon("flag")}<span>${escapeHtml(item.result).replaceAll("π₀.₅", "π<sub>0.5</sub>").replaceAll("π₀", "π<sub>0</sub>")}</span></p>`}
    ${item.phaseOne ? `<div class="findings"><a href="#${item.phaseOne}">Phase 1 paper in JISA ${icon("return")}</a>
      ${item.findings.map(text => `<p>${escapeHtml(text)}</p>`).join("")}</div>` : ""}
    ${resources(item)}
  </article>`;
}

function projectList(group) {
  const list = (items, course) => `<div class="project-list">${items.map(item => project(item, course)).join("\n")}</div>`;
  if (group.group !== "Coursework") return list(group.items, false);
  const courses = new Map();
  for (const item of group.items) {
    if (!group.terms?.[item.courseCode] || !item.context) throw new Error("Missing course for " + item.title);
    if (!courses.has(item.courseCode)) courses.set(item.courseCode, []);
    courses.get(item.courseCode).push(item);
  }
  return [...courses].map(([code, items]) =>
    `<div class="course"><h4>${icon("book")}<span>${escapeHtml(code)}</span> ${escapeHtml(items[0].context)}<span class="period">${icon("calendar")}${escapeHtml(group.terms[code])}</span></h4>${list(items, true)}</div>`
  ).join("\n");
}

const filters = [{ group: "All", items: data.projects.flatMap(g => g.items) }, ...data.projects]
  .map(({group, items}, i) =>
    `<button type="button" data-group="${i}" aria-pressed="${i === 0}" aria-controls="project-list">${escapeHtml(group)} <span>${items.length}</span></button>`).join("");
function bio(p) {
  return p.split(/(AmbiHTMLBench|information security|machine learning|large language model agents)/).map(part => {
    if (part === "AmbiHTMLBench") return `<a href="#ambihtmlbench">${part}</a>`;
    if (["information security", "machine learning", "large language model agents"].includes(part)) return `<strong>${part}</strong>`;
    return escapeHtml(part);
  }).join("");
}
if (!/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(profile.orcid)) throw new Error("Invalid ORCID");
const affiliation = `<a href="${href(profile.universityUrl)}" ${external}>${escapeHtml(profile.university)}${icon("external")}</a>`;
const content = {
  about: about.paragraphs.map(p => `<p>${bio(p)}</p>`).join("\n") +
    (about.cv ? `<p class="cv">Check out my <a href="${href(about.cv)}" ${external} aria-label="CV (PDF)">${icon("pdf")}CV${icon("external")}</a> here!</p>` : ""),
  academics: `<dl class="metrics">${data.academicPerformance.map(item =>
    `<div><dt>${escapeHtml(item.title)}</dt><dd><span>${escapeHtml(item.value)}</span>${item.scale ? `<small> / ${escapeHtml(item.scale)}</small>` : ""}</dd></div>`
  ).join("")}</dl>`,
  publications: data.publications.map(publication).join("\n"),
  projects: `<div class="filters" role="group" aria-label="Filter projects" hidden>${filters}</div>
    <div id="project-list">${data.projects.map((category, i) => `<div class="project-group" data-category="${i+1}">
      <h3>${escapeHtml(category.group)}</h3>${projectList(category)}
    </div>`).join("\n")}</div>`,
  interests: data.researchInterests.map(item =>
    `<article class="interest"><div class="symbol">${icon(item.glyph || "brain")}</div><div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.description)}</p>${related(item)}</div></article>`
  ).join("\n")
};

const ids = Object.keys(content);
const emblems = { about: "person", academics: "cap", publications: "book", projects: "stack", interests: "brain" };
const nav = ids.filter(id => id !== "about").map(id => `<a href="#${id}">${icon(emblems[id])}${escapeHtml(sectionTitles[id])}</a>`).join("");
const sections = ids.map(id => `<section id="${id}" aria-labelledby="${id}-title">
    <div class="section-head">
      <h2 id="${id}-title">${icon(emblems[id])}${escapeHtml(sectionTitles[id])}</h2>
    </div>
    ${content[id]}
  </section>`).join("\n");

const css = await readFile(resolve(root, "src/styles.css"), "utf8");
const script = await readFile(resolve(root, "src/interactions.js"), "utf8");
const monogram = await readFile(resolve(root, "assets/monogram.svg"));
const version = createHash("sha256").update(css).update(script).update(monogram).digest("hex").slice(0, 10);
const mark = href("assets/monogram.svg") + "?v=" + version;
const html = `<!doctype html>
<html lang="${escapeHtml(site.language)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${escapeHtml(site.description)}">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'">
  <title>${name} (${zh}) | ${escapeHtml(site.title)}</title>
  <link rel="icon" type="image/svg+xml" href="${mark}">
  <link rel="stylesheet" href="./styles.css?v=${version}">
  <script defer src="./interactions.js?v=${version}"></script>
</head>
<body id="top">
  <svg aria-hidden="true" width="0" height="0" class="sprite">${sprite}</svg>
  <a class="skip" href="#about">Skip to content</a>
  <header>
    <div class="wrap">
      <a class="brand" href="#top"><img width="38" height="38" src="${mark}" alt="P">${name}</a>
      <nav aria-label="Main navigation">${nav}<i class="marker" aria-hidden="true"></i></nav>
    </div>
    <div aria-hidden="true" class="reading-line"></div>
  </header>
  <main class="wrap">
    <div class="profile" aria-label="Profile">
      <div class="portrait"><img src="${href(profile.photo)}" width="591" height="827" alt="${escapeHtml(profile.photoAlt)}"></div>
      <div class="identity">
        <h1>${name} <span lang="zh-Hans">${zh}</span></h1>
        <p>${escapeHtml(profile.role)} in ${escapeHtml(profile.major)}</p>
        <p>${escapeHtml(profile.school)}, ${affiliation}</p>
        <div class="contacts">
          <span>${icon("pin")}${escapeHtml(profile.location)}</span>
          <div class="email-row">
            <a href="${email}">${icon("mail")}<span>${escapeHtml(profile.email)}</span></a>
            <button type="button" class="copy" hidden aria-label="Copy email address" title="Copy email address">${icon("copy")}${icon("check")}</button>
          </div>
          <a href="${href(profile.github)}" ${external}>${icon("github")}GitHub ${icon("external")}</a>
          <a class="orcid-link" href="https://orcid.org/${profile.orcid}" ${external} aria-label="ORCID ${profile.orcid}" title="${profile.orcid}">${icon("orcid")}ORCID ${icon("external")}</a>
        </div>
      </div>
    </div>
    ${sections}
  </main>
  <div class="toast" role="status"></div>
  <a href="#top" class="back" title="Back to top" aria-label="Back to top" hidden>${icon("return")}</a>
</body>
</html>
`;

await mkdir(out, { recursive: true });
await writeFile(resolve(out, "index.html"), html.replace(/[ \t]+$/gm, ""));
await writeFile(resolve(out, "styles.css"), css);
await writeFile(resolve(out, "interactions.js"), script);
await copyFile(resolve(root, "src/lucide.LICENSE"), resolve(out, "lucide.LICENSE.txt"));
await writeFile(resolve(out, ".nojekyll"), "");
for (const asset of assets) {
  await mkdir(dirname(resolve(out, asset)), { recursive: true });
  await copyFile(resolve(root, asset), resolve(out, asset));
}
console.log(`Built ${data.publications.length} papers, ${data.projects.flatMap(g => g.items).length} projects, ${assets.size} assets in ${out}`);
