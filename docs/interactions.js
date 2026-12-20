// Native hash links, project lists and contact links remain usable without this script.
(() => {
  for (const link of document.querySelectorAll("[data-expires]")) {
    const deadline = Date.parse(link.dataset.expires + "T00:00:00+08:00");
    function checkExpiry() {
      const remaining = deadline - Date.now();
      link.hidden = !(remaining > 0);
      if (!link.hidden) setTimeout(checkExpiry, Math.min(remaining, 86400000));
    }
    checkExpiry();
  }

  const header = document.querySelector("header");
  const nav = header.querySelector("nav");
  const tabs = [header.querySelector(".brand"), ...nav.querySelectorAll("a")];
  const sections = [document.querySelector("#about"), ...tabs.slice(1).map(tab => document.querySelector(tab.hash))];
  const marker = nav.querySelector(".marker");
  const progress = header.querySelector(".reading-line");
  const back = document.querySelector(".back");
  const footer = document.querySelector(".site-footer");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const notice = document.querySelector(".toast");
  let timer;
  function showToast(msg) {
    notice.textContent = msg;
    clearTimeout(timer);
    timer = setTimeout(() => { notice.textContent = ""; }, 2400);
  }

  let active = -1;
  let frame = 0;
  let resize = true;
  let destination = null;
  let idle;
  let footerVisible = false;

  // The underline previews a hovered tab without changing the active section.
  let preview = null;
  function positionMarker(tab) {
    marker.hidden = tab === tabs[0];
    if (marker.hidden) return;
    marker.style.width = tab.offsetWidth + "px";
    marker.style.transform = "translateX(" + tab.offsetLeft + "px)";
  }
  for (const tab of tabs.slice(1)) {
    tab.addEventListener("pointermove", event => {
      if (event.pointerType !== "mouse" || preview === tab) return;
      preview = tab;
      positionMarker(tab);
    });
    tab.addEventListener("pointerleave", () => {
      preview = null;
      positionMarker(tabs[active]);
    });
  }

  function update() {
    frame = 0;
    const threshold = header.offsetHeight + Math.min(140, innerHeight * 0.2);
    let index = 0;
    for (const [i, section] of sections.entries()) {
      if (section.getBoundingClientRect().top <= threshold) index = i;
    }
    const range = document.documentElement.scrollHeight - innerHeight;
    progress.style.transform = "scaleX(" + Math.min(1, Math.max(0, scrollY / Math.max(1, range))) + ")";
    if (scrollY >= range - 2) index = sections.length - 1;
    if (destination !== null && scrollY > 0) index = destination;
    if (active !== index || resize) {
      tabs[active]?.removeAttribute("aria-current");
      sections[active]?.classList.remove("current");
      sections[index].classList.add("current");
      const tab = tabs[index];
      tab.setAttribute("aria-current", "location");
      positionMarker(preview || tab);
      active = index;
      resize = false;
    }
    header.classList.toggle("raised", scrollY > 12);
    back.hidden = scrollY < innerHeight * 0.7 || footerVisible;
  }

  function refresh() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  function onResize() {
    resize = true;
    refresh();
  }
  function finishJump() {
    destination = null;
    refresh();
  }
  function releaseWhenIdle() {
    clearTimeout(idle);
    idle = setTimeout(finishJump, 155);
  }
  tabs.forEach((tab, i) => tab.addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    preview = null;
    positionMarker(tab);
    destination = i;
    refresh();
    releaseWhenIdle();
  }));
  window.addEventListener("scroll", () => {
    if (preview) {
      preview = null;
      positionMarker(tabs[active]);
    }
    if (destination !== null) releaseWhenIdle();
    refresh();
  }, {passive: true});
  window.addEventListener("resize", onResize);
  window.addEventListener("pageshow", onResize);
  window.addEventListener("wheel", finishJump, {passive: true});
  document.fonts?.ready.then(onResize);
  update();
  requestAnimationFrame(() => nav.classList.add("ready"));

  // Publications status filter & inline BibTeX citation drawer
  const pubFilters = document.querySelector(".pub-filters");
  const papers = [...document.querySelectorAll(".paper")];
  if (pubFilters) {
    pubFilters.hidden = false;
    pubFilters.addEventListener("click", event => {
      const btn = event.target.closest("button[data-pub-filter]");
      if (!btn || btn.getAttribute("aria-pressed") === "true") return;
      for (const b of pubFilters.querySelectorAll("button")) {
        b.setAttribute("aria-pressed", String(b === btn));
      }
      const mode = btn.dataset.pubFilter;
      for (const paper of papers) {
        const isConfirmed = Boolean(paper.querySelector(".status.confirmed"));
        const show = mode === "all" || (mode === "confirmed" ? isConfirmed : !isConfirmed);
        paper.hidden = !show;
      }
      refresh();
    });
  }
  for (const btn of document.querySelectorAll(".cite-btn")) {
    btn.hidden = false;
    btn.addEventListener("click", () => {
      const drawer = document.getElementById(btn.getAttribute("aria-controls"));
      const open = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", String(!open));
      drawer.hidden = open;
      refresh();
    });
  }
  for (const btn of document.querySelectorAll(".bib-copy")) {
    btn.addEventListener("click", async () => {
      const code = btn.closest(".bib-drawer").querySelector("code").textContent;
      try {
        await navigator.clipboard.writeText(code);
        showToast("BibTeX copied");
      } catch {
        showToast("Select and copy BibTeX manually");
      }
    });
  }

  // Projects filtering: category tabs + live search + interactive tag chips
  const filters = document.querySelector(".filters");
  const projectTools = document.querySelector(".project-tools");
  const groups = [...document.querySelectorAll(".project-group")];
  const allProjects = [...document.querySelectorAll(".project")];
  const searchInput = document.querySelector("#project-search");
  const searchClear = document.querySelector(".search-clear");
  const activeTagBox = document.querySelector(".active-tag");
  const matchCount = document.querySelector(".match-count");
  const emptyProjects = document.querySelector(".empty-projects");
  const resetProjectsBtn = document.querySelector(".reset-projects");

  let activeGroup = "0";
  let activeTag = "";
  let searchQuery = "";

  filters.hidden = false;
  if (projectTools) projectTools.hidden = false;

  function applyProjectFilters(animate) {
    const q = searchQuery.trim().toLowerCase();
    let visibleCount = 0;
    let lastCategory = null;

    for (const group of groups) {
      const inGroup = activeGroup === "0" || activeGroup === group.dataset.category;
      if (!inGroup) {
        group.hidden = true;
        continue;
      }
      let groupVisible = 0;
      for (const proj of group.querySelectorAll(".project")) {
        const textBlob = (proj.closest(".course") || proj).textContent.toLowerCase();
        const matchesQuery = !q || textBlob.includes(q);
        const tags = [...proj.querySelectorAll(".tags li")].map(li => li.textContent);
        const matchesTag = !activeTag || tags.includes(activeTag);
        const show = matchesQuery && matchesTag;
        proj.hidden = !show;
        if (show) {
          groupVisible++;
          visibleCount++;
        }
      }
      for (const course of group.querySelectorAll(".course")) {
        const hasVisible = [...course.querySelectorAll(".project")].some(p => !p.hidden);
        course.hidden = !hasVisible;
      }
      group.hidden = groupVisible === 0;
      if (!group.hidden) {
        group.querySelector("h3").hidden = lastCategory === group.dataset.category;
        lastCategory = group.dataset.category;
      }
      if (animate && !group.hidden && !reduced.matches) {
        group.animate?.([{opacity: 0.65, transform: "translateY(4px)"}, {opacity: 1, transform: "none"}],
          {duration: 210, easing: "ease-out"});
      }
    }

    for (const li of document.querySelectorAll(".tags li")) {
      li.classList.toggle("tag-active", Boolean(activeTag) && li.textContent === activeTag);
      li.setAttribute("aria-pressed", String(Boolean(activeTag) && li.textContent === activeTag));
    }

    if (activeTagBox) {
      activeTagBox.hidden = !activeTag;
      if (activeTag) {
        activeTagBox.innerHTML = "";
        const label = document.createElement("span");
        label.textContent = "Tag: " + activeTag;
        const clear = document.createElement("button");
        clear.type = "button";
        clear.setAttribute("aria-label", "Clear tag filter");
        clear.innerHTML = '<svg aria-hidden="true" class="icon x" viewBox="0 0 24 24"><use href="#i-x"/></svg>';
        clear.addEventListener("click", () => {
          activeTag = "";
          applyProjectFilters(true);
        });
        activeTagBox.append(label, clear);
      }
    }

    if (searchClear) searchClear.hidden = !searchQuery;
    if (matchCount) {
      matchCount.textContent = visibleCount === allProjects.length
        ? `Showing ${allProjects.length} of ${allProjects.length}`
        : `Showing ${visibleCount} of ${allProjects.length}`;
    }
    if (emptyProjects) emptyProjects.hidden = visibleCount > 0;
    refresh();
  }

  function filterProjects(selected, animate) {
    const top = filters.getBoundingClientRect().top;
    for (const button of filters.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button === selected));
    }
    activeGroup = selected.dataset.group;
    applyProjectFilters(animate);
    if (animate && top < header.offsetHeight) {
      document.querySelector("#projects").scrollIntoView({block: "start"});
    }
  }

  filters.addEventListener("click", event => {
    const selected = event.target.closest("button");
    if (!selected || selected.getAttribute("aria-pressed") === "true") return;
    filterProjects(selected, true);
  });

  if (searchInput) {
    searchInput.addEventListener("input", () => {
      searchQuery = searchInput.value;
      applyProjectFilters(false);
    });
    searchInput.addEventListener("keydown", event => {
      if (event.key === "Escape" && searchInput.value) {
        event.stopPropagation();
        searchInput.value = "";
        searchQuery = "";
        applyProjectFilters(false);
      }
    });
  }
  searchClear?.addEventListener("click", () => {
    searchInput.value = "";
    searchQuery = "";
    applyProjectFilters(true);
    searchInput.focus();
  });
  resetProjectsBtn?.addEventListener("click", () => {
    searchQuery = "";
    activeTag = "";
    if (searchInput) searchInput.value = "";
    filterProjects(filters.querySelector('[data-group="0"]'), true);
  });

  for (const li of document.querySelectorAll(".tags li")) {
    li.setAttribute("role", "button");
    li.tabIndex = 0;
    li.title = "Filter projects by " + li.textContent;
    const toggleTag = () => {
      if (li.closest(".paper")) {
        activeTag = li.textContent;
        searchQuery = "";
        if (searchInput) searchInput.value = "";
        const all = filters.querySelector('[data-group="0"]');
        filterProjects(all, false);
        all.focus({preventScroll: true});
        document.querySelector("#projects").scrollIntoView({block: "start"});
        return;
      }
      activeTag = activeTag === li.textContent ? "" : li.textContent;
      applyProjectFilters(true);
    };
    li.addEventListener("click", toggleTag);
    li.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggleTag();
      }
    });
  }

  // Links from research interests and browser history may target filtered projects.
  function revealEntry() {
    const entry = document.getElementById(location.hash.slice(1));
    if (!entry) return;
    const inHiddenGroup = entry.closest(".project-group[hidden]");
    const hiddenProj = entry.matches(".project[hidden]");
    const hiddenPaper = entry.matches(".paper[hidden]");
    if (inHiddenGroup || hiddenProj) {
      searchQuery = "";
      activeTag = "";
      if (searchInput) searchInput.value = "";
      filterProjects(filters.querySelector('[data-group="0"]'), false);
      entry.scrollIntoView();
    } else if (hiddenPaper && pubFilters) {
      pubFilters.querySelector('[data-pub-filter="all"]')?.click();
      entry.scrollIntoView();
    }
  }
  window.addEventListener("hashchange", revealEntry);
  document.querySelectorAll(".related a").forEach(link => {
    link.addEventListener("click", () => {
      if (link.hash === location.hash) revealEntry();
    });
  });

  // Quick Jump Command Palette (Cmd/Ctrl+K)
  const cmdTrigger = document.querySelector(".cmd-trigger");
  const palette = document.querySelector(".palette");
  const paletteInput = document.querySelector(".palette-input");
  const paletteList = document.querySelector(".palette-list");
  const paletteClose = document.querySelector(".palette-close");

  if (cmdTrigger && palette?.showModal) {
    cmdTrigger.hidden = false;
    const copyBtn = document.querySelector("button.copy");
    const cvLink = document.querySelector("#about .cv a");
    const paletteItems = [
      ...tabs.map((t, i) => ({
        title: i === 0 ? "About Me" : t.textContent.trim(),
        meta: "Section",
        search: (i === 0 ? "about me profile" : t.textContent.trim()).toLowerCase(),
        run: () => t.click()
      })),
      ...papers.map(p => ({
        title: p.querySelector("h3").textContent.trim(),
        meta: p.querySelector(".venue").textContent.trim(),
        search: (p.textContent || "").toLowerCase(),
        run: () => {
          pubFilters?.querySelector('[data-pub-filter="all"]')?.click();
          location.hash = "#" + p.id;
        }
      })),
      ...allProjects.map(p => ({
        title: p.querySelector(".project-title").textContent.trim(),
        meta: p.querySelector(".meta b").textContent.trim(),
        search: (p.textContent || "").toLowerCase(),
        run: () => {
          searchQuery = "";
          activeTag = "";
          if (searchInput) searchInput.value = "";
          filterProjects(filters.querySelector('[data-group="0"]'), false);
          location.hash = "#" + p.id;
          document.getElementById(p.id)?.scrollIntoView();
        }
      })),
      ...(cvLink ? [{
        title: "Open Curriculum Vitae (PDF)",
        meta: "Document",
        search: "cv curriculum vitae resume pdf",
        run: () => window.open(cvLink.href, "_blank", "noopener,noreferrer")
      }] : []),
      {
        title: "Copy Email Address",
        meta: "Action",
        search: "copy email contact address",
        run: () => copyBtn?.click()
      }
    ];

    let filtered = paletteItems;
    let selectedIndex = 0;

    function renderPalette() {
      const q = paletteInput.value.trim().toLowerCase();
      filtered = q ? paletteItems.filter(it => it.search.includes(q) || it.title.toLowerCase().includes(q)) : paletteItems.slice(0, 12);
      selectedIndex = Math.min(selectedIndex, Math.max(0, filtered.length - 1));
      paletteList.innerHTML = "";
      if (!filtered.length) {
        const empty = document.createElement("div");
        empty.className = "palette-empty";
        empty.textContent = "No matching sections, papers, or projects.";
        paletteList.append(empty);
        return;
      }
      filtered.forEach((item, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "palette-item";
        btn.setAttribute("role", "option");
        btn.setAttribute("aria-selected", String(idx === selectedIndex));
        const strong = document.createElement("strong");
        strong.textContent = item.title;
        const small = document.createElement("small");
        small.textContent = item.meta;
        btn.append(strong, small);
        btn.addEventListener("click", () => {
          palette.close();
          item.run();
        });
        paletteList.append(btn);
      });
    }

    function openPalette() {
      paletteInput.value = "";
      selectedIndex = 0;
      renderPalette();
      palette.showModal();
      paletteInput.focus();
    }

    cmdTrigger.addEventListener("click", openPalette);
    paletteClose.addEventListener("click", () => palette.close());
    palette.addEventListener("click", event => {
      if (event.target === palette) palette.close();
    });
    paletteInput.addEventListener("input", () => {
      selectedIndex = 0;
      renderPalette();
    });
    paletteInput.addEventListener("keydown", event => {
      if (!filtered.length) return;
      if (event.key === "ArrowDown") {
        event.preventDefault();
        selectedIndex = (selectedIndex + 1) % filtered.length;
        renderPalette();
        paletteList.children[selectedIndex]?.scrollIntoView({block: "nearest"});
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        selectedIndex = (selectedIndex - 1 + filtered.length) % filtered.length;
        renderPalette();
        paletteList.children[selectedIndex]?.scrollIntoView({block: "nearest"});
      } else if (event.key === "Enter") {
        event.preventDefault();
        const chosen = filtered[selectedIndex];
        palette.close();
        chosen?.run();
      }
    });
    document.addEventListener("keydown", event => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (palette.open) palette.close();
        else openPalette();
      } else if (event.key === "/" && !palette.open && document.activeElement.tagName !== "INPUT") {
        event.preventDefault();
        searchInput?.focus();
        searchInput?.scrollIntoView({block: "center"});
      }
    });
  }

  // Entrance animations, metric count-up, and footer collision guard
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      let stagger = 0;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        if (entry.target.matches("article")) {
          entry.target.style.animationDelay = Math.min(stagger * 45, 160) + "ms";
          stagger++;
        }
        entry.target.classList.add("seen");
        observer.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -30px 0px" });
    document.querySelectorAll("main section, main article").forEach(el => observer.observe(el));

    // Count-up animation for Academic Performance metrics when motion is allowed
    const metricsEl = document.querySelector(".metrics");
    if (metricsEl && !reduced.matches) {
      const mObs = new IntersectionObserver(entries => {
        if (!entries[0]?.isIntersecting) return;
        mObs.disconnect();
        for (const span of metricsEl.querySelectorAll("dd span")) {
          const raw = span.textContent.trim();
          const target = Number(raw);
          if (!Number.isFinite(target)) continue;
          const decimals = (raw.split(".")[1] || "").length;
          const start = performance.now();
          const duration = 680;
          const tick = now => {
            const t = Math.min(1, (now - start) / duration);
            const eased = 1 - Math.pow(1 - t, 3);
            span.textContent = (target * eased).toFixed(decimals);
            if (t < 1) requestAnimationFrame(tick);
            else span.textContent = raw;
          };
          requestAnimationFrame(tick);
        }
      }, { threshold: 0.35 });
      mObs.observe(metricsEl);
    }

    if (footer) {
      const fObs = new IntersectionObserver(entries => {
        footerVisible = Boolean(entries[0]?.isIntersecting);
        refresh();
      }, { threshold: 0.05 });
      fObs.observe(footer);
    }
  }

  // Subtle surface illumination on fine pointer devices
  let pointerFrame;
  const hover = matchMedia("(hover: hover) and (pointer: fine)");
  document.addEventListener("pointermove", event => {
    if (reduced.matches || !hover.matches) return;
    cancelAnimationFrame(pointerFrame);
    const surface = event.target.closest(".paper, .project, .metrics");
    if (!surface) return;
    pointerFrame = requestAnimationFrame(() => {
      const r = surface.getBoundingClientRect();
      surface.style.setProperty("--x", (event.clientX - r.left) + "px");
      surface.style.setProperty("--y", (event.clientY - r.top) + "px");
    });
  }, {passive: true});

  // Use hardware feedback only after an explicit activation on supported devices.
  document.addEventListener("click", event => {
    if (!event.isTrusted || reduced.matches || !event.target.closest("button, a")) return;
    if (typeof navigator.vibrate === "function") navigator.vibrate(8);
  });

  const copy = document.querySelector(".copy");
  const email = document.querySelector(".email-row a span");
  if (navigator.clipboard?.writeText) {
    for (const link of document.querySelectorAll(".permalink")) {
      link.title = "Copy link";
      link.setAttribute("aria-label", "Copy link to " + link.parentElement.textContent);
      link.addEventListener("click", async event => {
        if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
        event.preventDefault();
        try {
          await navigator.clipboard.writeText(link.href);
          copy.classList.remove("copied");
          showToast("Link copied");
        } catch {
          location.hash = link.hash;
          showToast("Copy the link from your address bar");
        }
      });
    }
    copy.hidden = false;
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(email.textContent);
        copy.classList.add("copied");
        showToast("Email copied");
      } catch {
        const range = document.createRange();
        range.selectNodeContents(email);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        showToast("Email selected. Press Ctrl+C or ⌘C.");
      }
      setTimeout(() => copy.classList.remove("copied"), 2400);
    });
  }
})();
