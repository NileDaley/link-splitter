(async () => {
  const { rules = DEFAULT_RULES } = await chrome.storage.sync.get("rules");
  const active = rules.filter((r) => siteMatches(r, location.hostname));
  if (!active.length) return;

  const SKIP = "script,style,textarea,input,[contenteditable],.ls-icon";

  function decorate(node, matches) {
    // Last to first so earlier offsets stay valid after each split.
    for (const m of matches.reverse()) {
      // Already decorated on a previous scan.
      if (m.end === node.length && node.nextSibling?.classList?.contains("ls-icon")) continue;
      // Already a link to the same place; no second affordance.
      if (node.parentElement.closest("a")?.href === new URL(m.url).href) continue;

      if (m.end < node.length) node.splitText(m.end);
      const icon = Object.assign(document.createElement("span"), {
        className: "ls-icon",
        textContent: "↗",
        title: `Open ${m.url} in split view`,
      });
      icon.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        chrome.runtime.sendMessage({ url: m.url });
      };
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

  scan(document.body);
  // ponytail: rescans the whole body, debounced. Scan only added nodes if a page gets slow.
  let timer;
  new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(() => scan(document.body), 300);
  }).observe(document.body, { childList: true, subtree: true });
})();
