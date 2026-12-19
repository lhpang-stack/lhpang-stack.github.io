# Homepage Maintenance Rules

## Delivery Workflow
- **Direct publish, no preview server**: Do not start a local HTTP preview server unless explicitly requested. For every approved change, run the build/test pipeline, commit all source and generated files (`assets/`, `docs/`), and push directly to `main`.
- **Single-source sync**: `content.json` drives both the homepage and the public CV.
  - Run `npm run cv && npm run build && npm test` whenever `content.json` (profile, academics, publications, projects, research interests, or `cv`) changes.
  - Run `npm run build && npm test` for pure HTML/CSS/JS changes.
- GitHub Pages publishes from `main` (`/docs`) automatically.

## Aesthetic Direction
- Maintain the **calm academic** aesthetic: authoritative, restrained, and lively in interaction (not flashy).
- Pair editorial serif headings/prose (`Iowan Old Style` / `Palatino` / `Georgia` + Songti) with `--sans` for navigation, badges, filters, buttons, tags, and lining tabular metrics.
- Palette: Oxford Navy (`#0e2238`), Slate Blue (`#1b4978`), Bronze Gold (`#d4b06a` / `#8c6b32`), warm ivory (`#f8f7f3`).

## Test & Privacy Invariants
- Keep `<article class="paper" id="...">` and `<article class="project" id="...">` free of extra attributes (`scripts/site.test.mjs` matches `id="...">` directly).
- Keep `.filters` containing only the 4 category buttons (indices `0..3`); place search/tag controls in `.project-tools`.
- Keep `.project` cards full-width matching `main` in a single vertical column (`scripts/desktop.mjs` asserts width and vertical ordering).
- Never add phone numbers, `NIS1336`, `schedule-management`, `Goertek`, `Phase [1-8]`, or the middle dot `·` in rendered HTML text.
- Keep `assets/Linhan_Pang_CV_web.pdf` free of phone numbers and removed/internal entries.
