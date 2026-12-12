// Native hash links, project lists and contact links remain usable without this script.
(() => {
  const header = document.querySelector("header");
  const nav = header.querySelector("nav");
  const tabs = Array.from(nav.querySelectorAll("a"));
  const sections = tabs.map(tab => document.querySelector(tab.hash));
  const marker = nav.querySelector(".marker");
  const progress = header.querySelector(".reading-line");
  const back = document.querySelector(".back");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let active = -1;
  let frame = 0;
  let resize = true;
  let destination = null;
  let idle;

  function update() {
    frame = 0;
    const threshold = header.offsetHeight + Math.min(140, innerHeight * 0.18);
    let index = 0;
    for (const [i, section] of sections.entries()) {
      if (section.getBoundingClientRect().top <= threshold) index = i;
    }
    const range = document.documentElement.scrollHeight - innerHeight;
    progress.style.transform = "scaleX(" + Math.min(1, Math.max(0, scrollY / Math.max(1, range))) + ")";
    if (scrollY >= range - 2) index = sections.length - 1;
    // During a long anchor jump, glide directly to the chosen tab.
    if (destination !== null) index = destination;
    if (active !== index || resize) {
      tabs[active]?.removeAttribute("aria-current");
      const tab = tabs[index];
      tab.setAttribute("aria-current", "location");
      marker.style.width = tab.offsetWidth + "px";
      marker.style.transform = "translateX(" + tab.offsetLeft + "px)";
      active = index;
      resize = false;
    }
    header.classList.toggle("raised", scrollY > 12);
    back.hidden = scrollY < innerHeight * 0.7;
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
    destination = i;
    refresh();
    releaseWhenIdle();
  }));
  window.addEventListener("scroll", () => {
    if (destination !== null) releaseWhenIdle();
    refresh();
  }, {passive: true});
  window.addEventListener("resize", onResize);
  window.addEventListener("pageshow", onResize);
  window.addEventListener("wheel", finishJump, {passive: true});
  document.fonts?.ready.then(onResize);
  update();
  requestAnimationFrame(() => nav.classList.add("ready"));

  const filters = document.querySelector(".filters");
  const groups = document.querySelectorAll(".project-group");
  filters.hidden = false;
  filters.addEventListener("click", event => {
    const selected = event.target.closest("button");
    if (!selected || selected.getAttribute("aria-pressed") === "true") return;
    filterProjects(selected, true);
  });
  function filterProjects(selected, animate) {
    const top = filters.getBoundingClientRect().top;
    for (const button of filters.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button === selected));
    }
    for (const group of groups) {
      group.hidden = selected.dataset.group !== "0" && selected.dataset.group !== group.dataset.category;
      if (animate && !group.hidden && !reduced.matches) {
        group.animate?.([{opacity: 0.55, transform: "translateY(5px)"}, {opacity: 1, transform: "none"}],
          {duration: 225, easing: "ease-out"});
      }
    }
    if (animate && top < header.offsetHeight) {
      document.querySelector("#projects").scrollIntoView({block: "start"});
    }
    refresh();
  }

  // Links from research interests and browser history may target filtered projects.
  function revealEntry() {
    const entry = document.getElementById(location.hash.slice(1));
    if (!entry?.closest(".project-group[hidden]")) return;
    filterProjects(filters.querySelector('[data-group="0"]'), false);
    entry.scrollIntoView();
  }
  window.addEventListener("hashchange", revealEntry);
  document.querySelectorAll(".related a").forEach(link => {
    link.addEventListener("click", () => {
      if (link.hash === location.hash) revealEntry();
    });
  });

  // Use hardware feedback only after an explicit activation on supported devices.
  document.addEventListener("click", event => {
    if (!event.isTrusted || reduced.matches || !event.target.closest("button, a")) return;
    if (typeof navigator.vibrate === "function") navigator.vibrate(8);
  });

  const copy = document.querySelector(".copy");
  const email = document.querySelector(".email-row a span");
  const notice = document.querySelector(".notice");
  let timer;
  if (navigator.clipboard?.writeText) {
    const toast = document.querySelector(".toast");
    let dismiss;
    for (const link of document.querySelectorAll(".permalink")) {
      link.title = "Copy link";
      link.setAttribute("aria-label", "Copy link to " + link.parentElement.textContent);
      link.addEventListener("click", async event => {
        if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
        event.preventDefault();
        try {
          await navigator.clipboard.writeText(link.href);
          toast.textContent = "Link copied";
        } catch {
          location.hash = link.hash;
          toast.textContent = "Copy the link from your address bar";
        }
        clearTimeout(dismiss);
        dismiss = setTimeout(() => { toast.textContent = ""; }, 2400);
      });
    }
    copy.hidden = false;
    copy.addEventListener("click", async () => {
      clearTimeout(timer);
      try {
        await navigator.clipboard.writeText(email.textContent);
        copy.classList.add("copied");
        notice.textContent = "Email copied";
      } catch {
        const range = document.createRange();
        range.selectNodeContents(email);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        notice.textContent = "Email selected. Press Ctrl+C or ⌘C.";
      }
      timer = setTimeout(() => {
        notice.textContent = "";
        copy.classList.remove("copied");
      }, 2400);
    });
  }
})();
