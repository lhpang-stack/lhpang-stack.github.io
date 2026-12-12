import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = resolve(root, "dist");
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

const paths = {
  mail: '<rect x="2" y="4.5" width="20" height="15" rx="2"/><path d="m3 6 9 7 9-7"/>',
  github: '<path fill="currentColor" stroke="none" d="M12 .8a11.5 11.5 0 0 0-3.64 22.41c.58.11.79-.25.79-.56v-2.2c-3.22.7-3.9-1.37-3.9-1.37-.53-1.33-1.29-1.69-1.29-1.69-1.05-.72.08-.7.08-.7 1.17.08 1.78 1.2 1.78 1.2 1.04 1.77 2.73 1.26 3.4.97.1-.75.41-1.26.74-1.55-2.57-.3-5.28-1.28-5.28-5.7 0-1.26.45-2.3 1.19-3.1-.12-.29-.52-1.47.11-3.06 0 0 .98-.31 3.18 1.18a11.06 11.06 0 0 1 5.8 0C17.17 5.14 18.14 5.45 18.14 5.45c.63 1.59.23 2.77.11 3.06.74.8 1.19 1.84 1.19 3.1 0 4.43-2.72 5.4-5.3 5.69.42.36.79 1.06.79 2.14v3.21c0 .31.21.68.8.56A11.5 11.5 0 0 0 12 .8Z"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3M12 14v3"/>',
  arrow: '<path d="M6 18 18 6M7 6h11v11"/>'
};
function icon(key) {
  return `<svg aria-hidden="true" class="icon ${key}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[key]}</svg>`;
}

const external = 'target="_blank" rel="noopener noreferrer"';
const email = "mailto:" + escapeHtml(profile.email);

function resource(link, label, title) {
  const text = link.label || label;
  const restricted = link.private ? " (requires repository access)" : "";
  const decoration = link.private ? icon("lock") : icon("arrow");
  const accessible = escapeHtml(`${text} — ${title}${restricted}`);
  return `<a href="${href(link.href)}" ${external} aria-label="${accessible}" title="${accessible}">${escapeHtml(text)}${decoration}</a>`;
}

function resources(item, paper = false) {
  if (!/^https:\/\/github\.com\/[^/]+\/[^/]+/.test(item.repository?.href)) {
    throw new Error(`Missing GitHub repository for ${item.title}`);
  }
  const parts = [];
  if (paper) parts.push(resource(item.pdf, "PDF", item.title));
  parts.push(resource(item.repository, "GitHub", item.title));
  for (const link of item.links || []) parts.push(resource(link, link.label, item.title));
  return `<div class="resources">${parts.join("")}</div>`;
}

function accessNote() {
  return `<p class="access">${icon("lock")} Private links require repository access.</p>`;
}

function publication(item) {
  const { title, authors, venue, year, ccf, status, submitted } = item;
  if (!title || !authors.includes(profile.name) || !venues[venue] || !Number.isInteger(year)
      || !["A", "B", "C"].includes(ccf) || !status || !item.pdf?.href) {
    throw new Error(`Incomplete publication: ${title}`);
  }
  const names = authors.map(name => name === profile.name
    ? `<strong>${escapeHtml(name)}</strong>` : escapeHtml(name)).join(", ");
  const date = submitted ? new Date(submitted).toLocaleDateString("en-US", {
    timeZone: "UTC", month: "short", day: "numeric", year: "numeric"
  }) : "";
  const statusClass = ["Accepted", "Published"].includes(status) ? " confirmed" : "";
  return `<article class="paper">
      <p class="venue"><span><b>${escapeHtml(venue)} ${year}</b> · CCF ${ccf}</span>
        <span class="status${statusClass}">${escapeHtml(status)}</span></p>
      <h3>${escapeHtml(title)}</h3>
      <p class="authors">${names}</p>
      <p class="outlet">${escapeHtml(venues[venue])}${date ? ` · Submitted <time datetime="${escapeHtml(submitted)}">${date}</time>` : ""}</p>
      ${resources(item, true)}
    </article>`;
}

function project(item) {
  return `<article class="project">
      <div class="project-title"><h4>${escapeHtml(item.title)}</h4><span>${escapeHtml(item.period)}</span></div>
      <p class="context">${escapeHtml(item.context)}</p>
      <p>${escapeHtml(item.description)}</p>
      ${resources(item)}
    </article>`;
}

const content = {
  about: about.paragraphs.map(p => `<p>${escapeHtml(p)}</p>`).join("\n") +
    (about.cv ? `<p class="cv">Check out my <a href="${href(about.cv)}" ${external}>CV</a> here!</p>` : ""),
  academics: `<dl class="metrics">${data.academicPerformance.map(item =>
    `<div><dt>${escapeHtml(item.title)}</dt><dd>${escapeHtml(item.value)}${item.scale ? `<small> / ${escapeHtml(item.scale)}</small>` : ""}</dd></div>`
  ).join("")}</dl>`,
  publications: data.publications.map(publication).join("\n"),
  projects: data.projects.map(group => `<div class="project-group">
    <h3>${escapeHtml(group.group)}</h3>${group.items.map(project).join("\n")}
    </div>`).join("\n"),
  interests: data.researchInterests.map(item =>
    `<article class="interest"><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.description)}</p></article>`
  ).join("\n")
};

const ids = Object.keys(content);
const nav = ids.map(id => `<a href="#${id}">${escapeHtml(sectionTitles[id])}</a>`).join("");
const sections = ids.map(id => {
  const items = id === "publications" ? data.publications :
    id === "projects" ? data.projects.flatMap(g => g.items) : [];
  const note = items.some(item => [item.pdf, item.repository, ...(item.links || [])].some(link => link?.private));
  return `<section id="${id}" aria-labelledby="${id}-title">
    <div class="section-head">
      <h2 id="${id}-title">${escapeHtml(sectionTitles[id])}</h2>
      ${note ? accessNote() : ""}
    </div>
    ${content[id]}
  </section>`;
}).join("\n");
const css = await readFile(resolve(root, "src/styles.css"), "utf8");
const version = createHash("sha256").update(css).digest("hex").slice(0, 10);
const name = escapeHtml(profile.name);
const zh = escapeHtml(profile.chineseName);
const html = `<!doctype html>
<html lang="${escapeHtml(site.language)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${escapeHtml(site.description)}">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">
  <title>${name} · ${zh} | ${escapeHtml(site.title)}</title>
  <link rel="icon" type="image/svg+xml" href="${href("assets/monogram.svg")}">
  <link rel="stylesheet" href="./styles.css?v=${version}">
</head>
<body id="top">
  <a class="skip" href="#about">Skip to content</a>
  <header>
    <div class="wrap">
      <a class="brand" href="#top">${name}</a>
      <nav aria-label="Main navigation">${nav}</nav>
    </div>
  </header>
  <main class="wrap">
    <aside aria-label="Contact">
      <img src="${href(profile.photo)}" width="591" height="827" alt="${escapeHtml(profile.photoAlt)}">
      <div class="contacts">
        <a href="${email}">${icon("mail")}<span>${escapeHtml(profile.email)}</span></a>
        <a href="${href(profile.github)}" ${external}>${icon("github")}GitHub</a>
      </div>
    </aside>
    <div class="body">
      <h1>${name} <span lang="zh-Hans">${zh}</span></h1>
      ${sections}
    </div>
  </main>
</body>
</html>
`;

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await writeFile(resolve(out, "index.html"), html);
await writeFile(resolve(out, "styles.css"), css);
await writeFile(resolve(out, ".nojekyll"), "");
for (const asset of assets) {
  await mkdir(dirname(resolve(out, asset)), { recursive: true });
  await copyFile(resolve(root, asset), resolve(out, asset));
}
console.log(`Built ${data.publications.length} papers, ${data.projects.flatMap(g => g.items).length} projects, ${assets.size} assets in ${out}`);
