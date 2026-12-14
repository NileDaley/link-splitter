const box = document.getElementById("rules");
const msg = document.getElementById("msg");

chrome.storage.sync.get({ rules: DEFAULT_RULES }).then(({ rules }) => {
  box.value = JSON.stringify(rules, null, 2);
});

document.getElementById("save").onclick = async () => {
  try {
    const rules = JSON.parse(box.value);
    if (!Array.isArray(rules)) throw new Error("Must be an array");
    for (const r of rules) {
      if (!Array.isArray(r.sites) || typeof r.url !== "string") throw new Error("Each rule needs sites[] and url");
      new RegExp(r.pattern); // throws on bad regex
    }
    await chrome.storage.sync.set({ rules });
    msg.textContent = "Saved";
  } catch (e) {
    msg.textContent = "Error: " + e.message;
  }
};
