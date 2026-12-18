const $ = (sel, el = document) => el.querySelector(sel);
const list = $("#rules");
const jsonBox = $("#json");
let rules = [];
let saveTimer;
let uid = 0;
let expandedRule;
let deletedRule;
let jsonDirty = false;
let revision = 0;
let saveQueue = Promise.resolve();

// Opened from the toolbar as a popup ("options.html?popup"), or as the full options page.
if (location.search === "?popup") document.body.classList.add("popup");
$("#expand").hidden = location.search !== "?popup";
$("#expand").onclick = () => chrome.runtime.openOptionsPage();
jsonBox.addEventListener("input", () => { jsonDirty = true; });

chrome.storage.local.get({ introDismissed: false }).then(({ introDismissed }) => {
  $(".intro").hidden = introDismissed === true;
}).catch(() => { $(".intro").hidden = false; });

$("#dismiss-intro").onclick = async () => {
  $("#dismiss-intro").disabled = true;
  try {
    await chrome.storage.local.set({ introDismissed: true });
    $(".intro").hidden = true;
    $("#add").focus();
  } catch {
    setSaved("Couldn't remember the dismissal. Please try again.", "warn");
  } finally {
    $("#dismiss-intro").disabled = false;
  }
};

// Only keep the fields that belong to the rule's mode, so the JSON stays readable.
const normalize = (r) => {
  const base = {
    name: String(r.name ?? ""),
    enabled: r.enabled !== false,
    sites: Array.isArray(r.sites) ? r.sites.map(String) : [],
    openIn: r.openIn === "tab" ? "tab" : "split",
    sample: String(r.sample ?? ""),
  };
  return r.mode === "simple"
    ? { ...base, mode: "simple", match: String(r.match ?? ""), link: String(r.link ?? "") }
    : { ...base, mode: "regex", pattern: String(r.pattern ?? ""), url: String(r.url ?? "") };
};

// Autosave: always store everything; the content script ignores rules that don't validate.
async function persist() {
  clearTimeout(saveTimer);
  saveTimer = undefined;
  const snapshot = rules.map(normalize);
  const savedRevision = revision;
  saveQueue = saveQueue.catch(() => {}).then(() => chrome.storage.sync.set({ rules: snapshot }));
  try {
    await saveQueue;
    if (savedRevision !== revision) return;
    if (!jsonDirty) jsonBox.value = JSON.stringify(rules, null, 2);
    setSaved("All changes saved", "ok");
    $("#retry").hidden = true;
  } catch {
    if (savedRevision !== revision) return;
    setSaved("Couldn't save. Keep this page open and retry.", "warn");
    $("#retry").hidden = false;
  }
}

function save() {
  revision++;
  clearTimeout(saveTimer);
  setSaved("Saving…");
  saveTimer = setTimeout(persist, 300);
}
$("#retry").onclick = persist;

// The popup closes as soon as it loses focus, so don't leave a pending save behind.
addEventListener("pagehide", () => saveTimer && persist());

function setSaved(text, kind = "") {
  const el = $("#saved");
  el.textContent = text;
  el.className = "saved " + kind;
}

const ordinal = (i) => ["1st", "2nd", "3rd"][i] ?? `${i + 1}th`;

// What each * (or capture group) found, so nobody has to know what $1 means.
function describeGroups(rule, groups) {
  if (!groups.length) return "";
  if (rule.mode === "simple") {
    return groups.length === 1 ? `* = ${groups[0]}` : groups.map((g, i) => `${ordinal(i)} * = ${g}`).join(" · ");
  }
  return groups.map((g, i) => `$${i + 1} = ${g}`).join(" · ");
}

function summary(rule) {
  if (rule.mode !== "simple" || ruleError(rule)) return "";
  const link = rule.link.replace(/^https?:\/\//, "");
  return `On ${rule.sites.join(", ")}, text like “${rule.match}” opens ${link} in ${rule.openIn === "tab" ? "a new tab" : "a split view"}.`;
}

function refresh(el, rule) {
  const err = ruleError(rule);
  const fresh = rule.mode === "simple" ? !rule.match && !rule.link : !rule.pattern && !rule.url; // don't scold a blank new rule
  el.classList.toggle("off", !rule.enabled);
  el.classList.toggle("invalid", !!err && !fresh && rule.enabled);
  const name = rule.name.trim() || (rule.mode === "simple" ? rule.match : rule.pattern) || "New rule";
  $(".rule-name", el).textContent = name;
  $(".rule-toggle", el).setAttribute("aria-label", `Edit ${name}`);
  $(".enabled", el).setAttribute("aria-label", `Enable ${name}`);
  $(".rule-description", el).textContent = rule.sites.length
    ? `${rule.sites.join(", ")} · ${rule.openIn === "tab" ? "New tab" : "Split view"}`
    : "Choose a site and the text to turn into a link";
  $(".rule-state", el).textContent = !rule.enabled ? "Paused" : err ? "Needs setup" : "Active";
  $(".open-hint", el).textContent = rule.openIn === "tab"
    ? "Opens in a new tab next to your current one."
    : "Opens beside your page. If split view is unavailable, opens in a new tab.";
  const box = $(".error", el);
  box.hidden = !err || fresh;
  box.textContent = err ?? "";
  const text = summary(rule);
  const sum = $(".summary", el);
  sum.hidden = !text;
  sum.textContent = text;
  renderPreview($(".preview", el), rule);
  updateCount();
}

function updateCount() {
  const active = rules.filter((rule) => rule.enabled && !ruleError(rule)).length;
  $("#rule-count").textContent = rules.length;
  $("#rule-status").textContent = rules.length ? `${active} active · click a rule to edit` : "Your next shortcut starts here";
}

function setExpanded(el, rule, open) {
  if (open) {
    for (const other of list.querySelectorAll(".card")) {
      other.classList.remove("expanded");
      $(".editor", other).hidden = true;
      $(".rule-toggle", other).setAttribute("aria-expanded", "false");
    }
  }
  expandedRule = open ? rule : undefined;
  el.classList.toggle("expanded", open);
  $(".editor", el).hidden = !open;
  $(".rule-toggle", el).setAttribute("aria-expanded", String(open));
}

function renderPreview(box, rule) {
  box.replaceChildren();
  if (!rule.sample || ruleError(rule)) {
    box.textContent = ruleError(rule) ? "Complete the rule above to preview its link." : "Try an example to see the text it finds and the link it creates.";
    return;
  }
  let matches = [];
  try {
    matches = findMatches(rule.sample, [rule]);
  } catch {} // bad regex or missing URL: the error box already says so

  const line = document.createElement("div");
  line.className = "sample-line";
  let pos = 0;
  for (const m of matches) {
    line.append(rule.sample.slice(pos, m.start));
    const mark = document.createElement("mark");
    mark.textContent = rule.sample.slice(m.start, m.end);
    line.append(mark);
    pos = m.end;
  }
  line.append(rule.sample.slice(pos));
  box.append(line);

  if (!matches.length) {
    const none = document.createElement("div");
    none.className = "nomatch";
    none.textContent = "No match yet. Check the spelling and capital letters against your pattern.";
    box.append(none);
  }
  for (const m of matches) {
    const label = document.createElement("div");
    label.className = "preview-label";
    label.textContent = `Opens in ${rule.openIn === "tab" ? "a new tab" : "split view"}${rule.enabled ? "" : " · rule is paused"}`;
    box.append(label);
    const out = document.createElement("div");
    out.className = "result";
    out.textContent = "↗ " + m.url;
    box.append(out);
    const found = describeGroups(rule, m.groups);
    if (found) {
      const cap = document.createElement("div");
      cap.className = "captures";
      cap.textContent = found;
      box.append(cap);
    }
  }
}

function card(rule) {
  const el = $("#rule-tpl").content.firstElementChild.cloneNode(true);
  const f = (sel) => $(sel, el);
  el.classList.add(rule.mode);
  const editorId = "editor-" + ++uid;
  f(".editor").id = editorId;
  f(".rule-toggle").setAttribute("aria-controls", editorId);
  f(".rule-toggle").onclick = () => setExpanded(el, rule, f(".editor").hidden);
  f(".done").onclick = () => {
    setExpanded(el, rule, false);
    f(".rule-toggle").focus();
    if (saveTimer) persist();
  };
  if (expandedRule === rule) {
    el.classList.add("expanded");
    f(".editor").hidden = false;
    f(".rule-toggle").setAttribute("aria-expanded", "true");
  }
  f(".enabled").checked = rule.enabled;
  f(".name").value = rule.name;
  f(".sites").value = rule.sites.join(", ");
  f(".sample").value = rule.sample;
  if (rule.mode === "simple") {
    f(".match").value = rule.match;
    f(".link").value = rule.link;
  } else {
    f(".pattern").value = rule.pattern;
    f(".url").value = rule.url;
  }
  const radioName = "open-" + ++uid;
  for (const radio of el.querySelectorAll(".open-in input")) {
    radio.name = radioName;
    radio.checked = radio.value === rule.openIn;
  }

  const bind = (sel, event, apply) => {
    f(sel).addEventListener(event, (e) => {
      apply(e.target);
      refresh(el, rule);
      save();
    });
  };
  bind(".enabled", "change", (t) => (rule.enabled = t.checked));
  bind(".name", "input", (t) => (rule.name = t.value));
  bind(".sites", "input", (t) => (rule.sites = parseSites(t.value)));
  bind(".sample", "input", (t) => (rule.sample = t.value));
  bind(".match", "input", (t) => (rule.match = t.value));
  bind(".link", "input", (t) => (rule.link = t.value));
  bind(".pattern", "input", (t) => (rule.pattern = t.value));
  bind(".url", "input", (t) => (rule.url = t.value));
  for (const radio of el.querySelectorAll(".open-in input")) {
    radio.addEventListener("change", () => {
      rule.openIn = radio.value;
      refresh(el, rule);
      save();
    });
  }

  f(".del").onclick = () => {
    const index = rules.indexOf(rule);
    deletedRule = { rule, index };
    rules.splice(index, 1);
    expandedRule = undefined;
    render();
    save();
    $("#notice").hidden = false;
    $("#notice-text").textContent = `Deleted “${rule.name || "Untitled rule"}”.`;
    $("#undo").focus();
  };
  refresh(el, rule);
  return el;
}

function render() {
  if (!rules.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    const heading = document.createElement("h3");
    heading.textContent = "Make your first connection";
    const description = document.createElement("p");
    description.textContent = "Add a rule to turn ticket numbers, preview URLs, or familiar text into a handy shortcut.";
    empty.append(heading, description);
    list.replaceChildren(empty);
  } else {
    list.replaceChildren(...rules.map(card));
  }
  if (!jsonDirty) jsonBox.value = JSON.stringify(rules, null, 2);
  updateCount();
}

function addRule(rule, focus) {
  rules.push(rule);
  expandedRule = rule;
  render();
  save();
  const el = list.lastElementChild;
  $(focus, el).focus();
  el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" });
}

$("#add").onclick = () => addRule(normalize({ mode: "simple" }), ".sites");
$("#undo").onclick = () => {
  if (!deletedRule) return;
  rules.splice(deletedRule.index, 0, deletedRule.rule);
  expandedRule = deletedRule.rule;
  deletedRule = undefined;
  $("#notice").hidden = true;
  render();
  save();
  $(".expanded .rule-toggle", list).focus();
};

const jsonMsg = $("#json-msg");
$("#copy-json").onclick = async () => {
  try {
    await navigator.clipboard.writeText(JSON.stringify(rules, null, 2));
    jsonMsg.textContent = "Rules copied. Keep them somewhere safe.";
  } catch {
    jsonMsg.textContent = "Couldn't copy. Select the JSON and copy it manually.";
    jsonBox.focus();
    jsonBox.select();
  }
};
function restoreRules(json) {
  try {
    const parsed = JSON.parse(json.replace(/^\uFEFF/, ""));
    if (!Array.isArray(parsed)) throw new Error("expected an array of rules");
    if (parsed.some((rule) => !rule || typeof rule !== "object" || Array.isArray(rule))) throw new Error("each rule must be an object");
    const restored = parsed.map(normalize);
    if (rules.length && !confirm(`Replace your ${rules.length} current rules with ${restored.length} restored rules?`)) return;
    rules = restored;
    expandedRule = undefined;
    jsonDirty = false;
    deletedRule = undefined;
    $("#notice").hidden = true;
    render();
    save();
    jsonMsg.textContent = `Applied ${rules.length} rule${rules.length === 1 ? "" : "s"}.`;
  } catch (e) {
    jsonMsg.textContent = "Not applied: " + e.message;
  }
}
$("#apply-json").onclick = () => restoreRules(jsonBox.value);

$("#download-json").onclick = () => {
  const blob = new Blob([JSON.stringify(rules, null, 2) + "\n"], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "link-splitter-rules.json";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  jsonMsg.textContent = "JSON download started.";
};

$("#import-json").onclick = () => $("#json-file").click();
$("#json-file").onchange = async () => {
  const file = $("#json-file").files[0];
  if (!file) return;
  $("#import-json").disabled = true;
  try {
    restoreRules(await file.text());
  } catch {
    jsonMsg.textContent = "Couldn't read that file. Please choose it again.";
  } finally {
    $("#json-file").value = "";
    $("#import-json").disabled = false;
  }
};
$("#reset").onclick = () => {
  if (!confirm("Replace all rules with the defaults?")) return;
  rules = DEFAULT_RULES.map(normalize);
  jsonDirty = false;
  deletedRule = undefined;
  $("#notice").hidden = true;
  render();
  save();
  jsonMsg.textContent = "Reset to defaults.";
};

$("#add").disabled = true;
$("#apply-json").disabled = true;
$("#reset").disabled = true;
$("#copy-json").disabled = true;
chrome.storage.sync.get({ rules: DEFAULT_RULES }).then((stored) => {
  rules = stored.rules.map(normalize);
  render();
  $("#add").disabled = false;
  $("#apply-json").disabled = false;
  $("#reset").disabled = false;
  $("#copy-json").disabled = false;
  $("#download-json").disabled = false;
  $("#import-json").disabled = false;
}).catch(() => {
  setSaved("Couldn't load rules. Reopen this page to try again.", "warn");
});
