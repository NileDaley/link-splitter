// Shared by the content script and the options page (and test.js under node).
// Every rule has: name, enabled, sites ["github.com"], openIn ("split" | "tab"), sample (options page only).
// `sites` match the hostname or any subdomain. Then one of:
//   simple: { mode: "simple", match: "TASK-*", link: "https://x/browse/TASK-*" }
//     `*` in `match` is a run of letters, numbers, - and _. Each `*` in `link` is filled with what the
//     matching `*` found, in order. Everything else is literal.
//   regex:  { mode: "regex", pattern: "TASK-\\d+", url: "https://x/browse/$0" }
//     `$0` is the whole match, `$1`..`$9` are groups. Rules saved before simple mode have no `mode`; they're regex.
const DEFAULT_RULES = [
  {
    name: "Project ticket",
    enabled: true,
    mode: "simple",
    sites: ["github.com"],
    match: "TASK-*",
    link: "https://issues.example.com/TASK-*",
    openIn: "split",
    sample: "Ticket: TASK-1234",
  },
  {
    name: "Preview environment",
    enabled: true,
    mode: "simple",
    sites: ["github.com"],
    match: "https://pr-*.preview.example.com",
    link: "https://pr-*.preview.example.com",
    openIn: "split",
    sample: "Preview: https://pr-1845.preview.example.com",
  },
  {
    name: "QA preview environment",
    enabled: true,
    mode: "simple",
    sites: ["github.com"],
    match: "https://pr-*.preview-qa.example.com",
    link: "https://pr-*.preview-qa.example.com",
    openIn: "split",
    sample: "Preview: https://pr-1845.preview-qa.example.com",
  },
];

const isSimple = (rule) => rule.mode === "simple";
const stars = (s) => (s.match(/\*/g) || []).length;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function siteMatches(rule, host) {
  return (rule.sites || []).some((s) => host === s || host.endsWith("." + s));
}

// A rule as { re, toUrl(match) }. Throws on an invalid regex rule.
function compile(rule) {
  if (isSimple(rule)) {
    const match = rule.match ?? "";
    // \b so "TASK-1" doesn't match inside "XTASK-1".
    const src = (/^\w/.test(match) ? "\\b" : "") + match.split("*").map(escapeRegex).join("([\\w-]+)");
    return {
      re: new RegExp(src, "g"),
      toUrl(m) {
        let n = 0;
        return rule.link.replace(/\*/g, () => m[++n] ?? "");
      },
    };
  }
  return {
    re: new RegExp(rule.pattern, "g"),
    toUrl: (m) => rule.url.replace(/\$(\d)/g, (_, i) => m[i] ?? ""),
  };
}

// Returns a message if the rule can't work, otherwise null.
function ruleError(rule) {
  if (isSimple(rule)) {
    if (!(rule.match ?? "").replace(/\*/g, "").trim()) return "Add the text to look for, with * for the part that changes.";
    if (!rule.link) return "Add a link to open.";
    if (stars(rule.link) > stars(rule.match)) return "The link has more * than the text, so it can't fill them all in.";
  } else {
    if (!rule.pattern) return "Add a pattern to match.";
    try {
      new RegExp(rule.pattern, "g");
    } catch (e) {
      return "Invalid regex: " + e.message.replace(/^Invalid regular expression: \/.*\/[a-z]*: /, "");
    }
    if (!rule.url) return "Add a URL to open.";
  }
  if (!rule.sites?.length) return "Add at least one site to run on.";
  return null;
}

// Rules that are on, valid, and apply to this host.
function activeRules(rules, host) {
  return rules.filter((r) => r.enabled !== false && !ruleError(r) && siteMatches(r, host));
}

// "https://GitHub.com/foo, gitlab.com" -> ["github.com", "gitlab.com"]
function parseSites(text) {
  return text
    .split(/[\s,]+/)
    .map((s) => s.toLowerCase().replace(/^[a-z]+:\/\//, "").replace(/[/:?#].*$/, ""))
    .filter(Boolean);
}

// Non-overlapping matches of every rule in `text`, sorted by position.
// `groups` is what each * (simple) or capture group (regex) found.
function findMatches(text, rules) {
  const all = [];
  for (const rule of rules) {
    const { re, toUrl } = compile(rule);
    const openIn = rule.openIn === "tab" ? "tab" : "split";
    for (const m of text.matchAll(re)) {
      if (!m[0]) continue;
      all.push({ start: m.index, end: m.index + m[0].length, url: toUrl(m), openIn, groups: m.slice(1) });
    }
  }
  all.sort((a, b) => a.start - b.start);
  let lastEnd = 0;
  return all.filter((m) => m.start >= lastEnd && ((lastEnd = m.end), true));
}

if (typeof module !== "undefined") {
  module.exports = { DEFAULT_RULES, siteMatches, ruleError, activeRules, parseSites, findMatches };
}
