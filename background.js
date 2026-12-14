chrome.runtime.onMessage.addListener(({ url }, sender) => {
  open(url, sender.tab.id);
});

async function open(url, tabId) {
  const tab = await chrome.tabs.get(tabId);

  // Already split: reuse the other side instead of stacking another tab.
  // ponytail: also replaces a split you made by hand; track opened ids if that bites.
  if (tab.splitViewId > -1) {
    const tabs = await chrome.tabs.query({ windowId: tab.windowId });
    const other = tabs.find((t) => t.splitViewId === tab.splitViewId && t.id !== tab.id);
    if (other) return chrome.tabs.update(other.id, { url });
  }

  try {
    await chrome.tabs.create({ url, splitWithTabId: tab.id });
  } catch {
    // Chrome without the split view API: plain tab next to the current one.
    await chrome.tabs.create({ url, index: tab.index + 1, openerTabId: tab.id });
  }
}
