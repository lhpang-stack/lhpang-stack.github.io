import { mkdtemp, readFile, rm, copyFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const exec = promisify(execFile);
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(await readFile(resolve(root, "content.json"), "utf8"));
const { profile, academicPerformance, venues, publications, projects, researchInterests, cv } = data;

function texEscape(value = "") {
  return String(value)
    .replaceAll("\\", "\\textbackslash{}")
    .replaceAll("&", "\\&")
    .replaceAll("%", "\\%")
    .replaceAll("$", "\\$")
    .replaceAll("#", "\\#")
    .replaceAll("_", "\\_")
    .replaceAll("{", "\\{")
    .replaceAll("}", "\\}")
    .replaceAll("~", "\\textasciitilde{}")
    .replaceAll("^", "\\textasciicircum{}")
    .replaceAll("π₀.₅", "$\\pi_{0.5}$")
    .replaceAll("π₀", "$\\pi_{0}$")
    .replaceAll("²", "$^{2}$")
    .replaceAll("–", "--")
    .replaceAll("—", "---")
    .replaceAll("’", "'")
    .replaceAll("“", "``")
    .replaceAll("”", "''");
}

function formatSubmitted(iso) {
  if (!iso) return "";
  return new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}

const pubLines = publications.map(p => {
  const venueFull = texEscape(venues[p.venue] || p.venue);
  const authors = p.authors
    .map(a => (a === profile.name ? `\\textbf{${texEscape(a)}}` : texEscape(a)))
    .join(", ");
  const sole = p.authors.length === 1 ? " (sole author)" : "";
  const statusTag = p.status === "Published online"
    ? `\\statusconfirmed{Published online}`
    : `\\statusreview{${texEscape(p.status)}}`;
  const titleText = texEscape(p.title) + (/[?!.]$/.test(p.title.trim()) ? "" : ".");
  const outletInfo = p.doi
    ? `\\textit{${venueFull}}, Vol.~${texEscape(p.volume)} (${texEscape(p.month)} ${p.year}), Article ${texEscape(p.article)}. \\href{https://doi.org/${p.doi}}{doi:${texEscape(p.doi).replace("/", "/\\allowbreak ")}}`
    : `\\textit{${venueFull}} (${texEscape(p.venue)} ${p.year}, CCF-${texEscape(p.ccf)}) --- Submitted ${texEscape(formatSubmitted(p.submitted))}.`;
  return `\\item ${authors}${sole}. \`\`${titleText}'' ${outletInfo} ${statusTag}`;
}).join("\n\n");

const researchGroup = projects.find(g => g.group === "Research Projects")?.items || [];
const advisedResearch = researchGroup.filter(item => item.advisor);
const independentResearch = researchGroup.filter(item => !item.advisor);

const advisedLines = advisedResearch.map(item => {
  const metaParts = [item.context, `Advised by ${item.advisor}`].filter(Boolean).map(texEscape).join(" \\textbar{} ");
  return `\\cventry{${texEscape(item.title)}}{${texEscape(item.period)}}{${metaParts}}{${texEscape(item.description)}}`;
}).join("\n\n");

const independentLines = independentResearch.map(item => {
  return `\\item \\textbf{${texEscape(item.title)}} (${texEscape(item.domain)}, ${texEscape(item.period)}): ${texEscape(item.description)}`;
}).join("\n");

const courseworkGroup = projects.find(g => g.group === "Coursework")?.items || [];
const softwareGroup = projects.find(g => g.group === "Personal Software")?.items || [];

const softwareLines = softwareGroup.map(item =>
  `\\cventry{${texEscape(item.title)}}{${texEscape(item.period)}}{${texEscape(item.domain)} \\textbar{} ${texEscape(item.role)}}{${texEscape(item.description)}}`
).join("\n\n");

const courseworkLines = courseworkGroup.map(item =>
  `\\item \\textbf{${texEscape(item.courseCode)}: ${texEscape(item.title)}} --- ${texEscape(item.description)}`
).join("\n");

const serviceLines = cv.service.map(s =>
  `\\cvcompact{${texEscape(s.role)}}{${texEscape(s.period)}}{${texEscape(s.context)}${s.detail ? `. ${texEscape(s.detail)}` : ""}}`
).join("\n\n");

const honorLines = cv.honors.map(h =>
  `\\cvrow{${texEscape(h.title)}}{${texEscape(h.period)}}`
).join("\n");

const skillLines = cv.skills.map(s =>
  `\\item \\textbf{${texEscape(s.label)}:} ${texEscape(s.items)}`
).join("\n");

const interestSummary = researchInterests.map(r => texEscape(r.title)).join(" \\textbar{} ");
const metricsLine = academicPerformance
  .map(m => `\\textbf{${texEscape(m.title)}:} ${texEscape(m.value)}${m.scale ? `/${texEscape(m.scale)}` : ""}`)
  .join(" \\quad\\textbar{}\\quad ");

const tex = `\\documentclass[10pt,a4paper]{article}
\\usepackage[top=0.58in,bottom=0.58in,left=0.62in,right=0.62in]{geometry}
\\usepackage{fontspec}
\\usepackage{microtype}
\\usepackage{xcolor}
\\usepackage{titlesec}
\\usepackage{enumitem}
\\usepackage{hyperref}
\\usepackage{fancyhdr}
\\usepackage{lastpage}

\\definecolor{OxfordNavy}{HTML}{0E2238}
\\definecolor{SlateBlue}{HTML}{1B4978}
\\definecolor{BronzeGold}{HTML}{8C6B32}
\\definecolor{InkText}{HTML}{1E2B3A}
\\definecolor{MutedSlate}{HTML}{556677}
\\definecolor{RuleLine}{HTML}{CFD7E0}
\\definecolor{BadgeConfBg}{HTML}{EDF6F2}
\\definecolor{BadgeConfFg}{HTML}{15573E}
\\definecolor{BadgeRevBg}{HTML}{FAF4E8}
\\definecolor{BadgeRevFg}{HTML}{7C5210}

\\setmainfont{Palatino}[
  Ligatures=TeX,
  UprightFont=*,
  BoldFont=* Bold,
  ItalicFont=* Italic
]
\\setsansfont{Avenir Next}[
  Scale=0.92,
  UprightFont=* Regular,
  BoldFont=* Demi Bold
]
\\newfontfamily\\zhfont{Songti TC}

\\hypersetup{
  colorlinks=true,
  urlcolor=SlateBlue,
  linkcolor=SlateBlue,
  pdftitle={${texEscape(profile.name)} - Curriculum Vitae},
  pdfauthor={${texEscape(profile.name)}}
}

\\pagestyle{fancy}
\\fancyhf{}
\\renewcommand{\\headrulewidth}{0pt}
\\fancyfoot[L]{\\sffamily\\fontsize{8}{10}\\selectfont\\color{MutedSlate} ${texEscape(profile.name)} --- Curriculum Vitae}
\\fancyfoot[R]{\\sffamily\\fontsize{8}{10}\\selectfont\\color{MutedSlate} Page \\thepage\\ of \\pageref{LastPage}}

\\setlength{\\parindent}{0pt}
\\setlength{\\parskip}{0pt}
\\color{InkText}

\\titleformat{\\section}
  {\\sffamily\\fontsize{9.5}{12}\\selectfont\\bfseries\\color{OxfordNavy}}
  {}
  {0pt}
  {\\MakeUppercase}
  [{\\color{RuleLine}\\vspace{2pt}\\hrule height 0.6pt}]
\\titlespacing*{\\section}{0pt}{11pt}{5.5pt}

\\newcommand{\\cventry}[4]{%
  \\begin{minipage}[t]{\\textwidth}
    {\\bfseries\\fontsize{10.2}{13}\\selectfont\\color{OxfordNavy} #1}\\hfill{\\sffamily\\fontsize{8.8}{12}\\selectfont\\color{MutedSlate} #2}\\\\[1pt]
    {\\sffamily\\fontsize{8.8}{12}\\selectfont\\color{SlateBlue} #3}\\\\[2.5pt]
    {\\fontsize{9.5}{13.2}\\selectfont #4}
  \\end{minipage}\\par\\vspace{6pt}%
}

\\newcommand{\\cvcompact}[3]{%
  {\\bfseries\\fontsize{9.8}{12.5}\\selectfont\\color{OxfordNavy} #1}\\hfill{\\sffamily\\fontsize{8.8}{12}\\selectfont\\color{MutedSlate} #2}\\\\[1pt]
  {\\fontsize{9.2}{12.6}\\selectfont\\color{MutedSlate} #3}\\par\\vspace{4.5pt}%
}

\\newcommand{\\cvrow}[2]{%
  {\\fontsize{9.5}{13}\\selectfont\\textbf{\\color{OxfordNavy}#1}}\\hfill{\\sffamily\\fontsize{8.8}{12}\\selectfont\\color{MutedSlate} #2}\\par\\vspace{3pt}%
}

\\newcommand{\\statusconfirmed}[1]{%
  \\begingroup\\sffamily\\fontsize{7.5}{9.5}\\selectfont
  \\colorbox{BadgeConfBg}{\\color{BadgeConfFg}\\textbf{#1}}%
  \\endgroup
}
\\newcommand{\\statusreview}[1]{%
  \\begingroup\\sffamily\\fontsize{7.5}{9.5}\\selectfont
  \\colorbox{BadgeRevBg}{\\color{BadgeRevFg}\\textbf{#1}}%
  \\endgroup
}

\\begin{document}

% Header Accent Rule
{\\color{BronzeGold}\\hrule height 1.5pt}
\\vspace{9pt}

% Name & Contacts
{\\fontsize{22}{25}\\selectfont\\bfseries\\color{OxfordNavy} ${texEscape(profile.name)}}%
\\hspace{7pt}{\\color{RuleLine}|}\\hspace{7pt}{\\zhfont\\fontsize{13.5}{18}\\selectfont\\color{SlateBlue} ${profile.chineseName}}
\\hfill{\\sffamily\\fontsize{8.5}{11}\\selectfont\\color{MutedSlate} ${texEscape(profile.location)}}\\\\[4pt]
{\\sffamily\\fontsize{9.5}{13}\\selectfont\\color{SlateBlue}\\textbf{${texEscape(profile.role)}} \\textbar{} ${texEscape(profile.school)}, ${texEscape(profile.university)}}\\\\[4pt]
{\\sffamily\\fontsize{8.8}{12}\\selectfont\\color{MutedSlate}
  \\href{mailto:${profile.email}}{${texEscape(profile.email)}} \\quad\\textbar{}\\quad
  \\href{https://lhpang-stack.github.io/}{lhpang-stack.github.io} \\quad\\textbar{}\\quad
  \\href{${profile.github}}{github.com/lhpang-stack} \\quad\\textbar{}\\quad
  \\href{https://orcid.org/${profile.orcid}}{ORCID: ${profile.orcid}}
}
\\vspace{6pt}
{\\color{OxfordNavy}\\hrule height 0.7pt}

\\section{Education}
\\cventry{${texEscape(profile.university)}}{${texEscape(cv.education.period)}}{${texEscape(cv.education.degree)}, ${texEscape(profile.school)}}{${metricsLine}}
{\\fontsize{9.3}{13}\\selectfont\\textbf{\\color{OxfordNavy}Research Interests:} ${interestSummary}. Seeking research collaborations and academic/industry internship opportunities.}

\\section{Publications \\& Manuscripts}
\\begin{enumerate}[leftmargin=1.5em,itemsep=4.5pt,topsep=1pt,parsep=0pt]
${pubLines}
\\end{enumerate}

\\section{Research Experience}
${advisedLines}

\\vspace{-1pt}
{\\bfseries\\fontsize{9.8}{12.5}\\selectfont\\color{OxfordNavy} Independent Research Studies (Network Security, Auditable ML \\& Software Forensics)}\\hfill{\\sffamily\\fontsize{8.8}{12}\\selectfont\\color{MutedSlate} 2026}\\\\[2pt]
\\begin{itemize}[leftmargin=1.3em,itemsep=2.4pt,topsep=1pt,parsep=0pt]
\\interlinepenalty=10000
${independentLines}
\\end{itemize}

\\section{Software \\& Selected Coursework}
${softwareLines}
\\begin{itemize}[leftmargin=1.3em,itemsep=2.4pt,topsep=1pt,parsep=0pt]
\\interlinepenalty=10000
${courseworkLines}
\\end{itemize}

\\section{Academic Service}
${serviceLines}

\\section{Honors \\& Awards}
${honorLines}

\\section{Technical Skills \\& Languages}
\\begin{itemize}[leftmargin=1.3em,itemsep=2.5pt,topsep=1pt,parsep=0pt]
${skillLines}
\\end{itemize}

\\end{document}
`;

const dir = await mkdtemp(resolve(tmpdir(), "cv-build-"));
try {
  const texPath = resolve(dir, "cv.tex");
  await (await import("node:fs/promises")).writeFile(texPath, tex, "utf8");
  const xelatex = "/Library/TeX/texbin/xelatex";
  await exec(xelatex, ["-interaction=nonstopmode", "-halt-on-error", texPath], { cwd: dir });
  await exec(xelatex, ["-interaction=nonstopmode", "-halt-on-error", texPath], { cwd: dir });
  const target = resolve(root, "assets/Linhan_Pang_CV_web.pdf");
  await copyFile(resolve(dir, "cv.pdf"), target);
  console.log(`Built synchronized CV PDF at ${target}`);
} finally {
  await rm(dir, { recursive: true, force: true });
}
