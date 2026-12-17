(async () => {
  const SKIP = "script,style,textarea,input,[contenteditable],.ls-icon";
  let active = [];
  let observer;
  let timer;

  function decorate(node, matches) {
    // Last to first so earlier offsets stay valid after each split.
    for (const m of matches.reverse()) {
      // Already decorated on a previous scan.
      if (m.end === node.length && node.nextSibling?.classList?.contains("ls-icon")) continue;

      if (m.end < node.length) node.splitText(m.end);
      const icon = document.createElement("span");
      icon.className = "ls-icon";
      const where = m.openIn === "tab" ? "a new tab" : "split view";
      icon.title = `Open ${m.url} in ${where}`;
      icon.tabIndex = 0;
      icon.setAttribute("role", "button");
      icon.setAttribute("aria-label", `Open ${m.url} in ${where}`);
      const open = (e) => {
        e.preventDefault();
        e.stopPropagation();
        chrome.runtime.sendMessage({ url: m.url, openIn: m.openIn });
      };
      icon.onclick = open;
      icon.onkeydown = (e) => (e.key === "Enter" || e.key === " ") && open(e);
      node.after(icon);
    }
  }

  function scan(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) =>
        n.parentElement?.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const matches = findMatches(node.data, active);
      if (matches.length) decorate(node, matches);
    }
  }

  // Runs on load and whenever rules change in the options page.
  function apply(rules) {
    active = activeRules(rules, location.hostname);
    observer?.disconnect();
    clearTimeout(timer);
    document.querySelectorAll(".ls-icon").forEach((i) => i.remove());
    if (!active.length || !document.body) return;

    scan(document.body);
    // ponytail: rescans the whole body, debounced. Scan only added nodes if a page gets slow.
    observer ??= new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => scan(document.body), 300);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  const { rules = DEFAULT_RULES } = await chrome.storage.sync.get("rules");
  apply(rules);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "sync" && changes.rules) apply(changes.rules.newValue ?? DEFAULT_RULES);
  });
})();
