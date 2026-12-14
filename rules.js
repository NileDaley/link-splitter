// Shared by the content script and the options page (and test.js under node).
// A rule: { sites: ["github.com"], pattern: "TASK-\\d+", url: "https://x/browse/$0" }
// `sites` match the hostname or any subdomain. `url` supports $0 (whole match) and $1..$9 (groups).
const DEFAULT_RULES = [
  {
    sites: ["github.com"],
    pattern: "TASK-\\d+",
    url: "https://issues.example.com/$0",
  },
];

function siteMatches(rule, host) {
  return rule.sites.some((s) => host === s || host.endsWith("." + s));
}

// Non-overlapping matches of every rule in `text`, sorted by position.
function findMatches(text, rules) {
  const all = [];
  for (const rule of rules) {
    for (const m of text.matchAll(new RegExp(rule.pattern, "g"))) {
      all.push({
        start: m.index,
        end: m.index + m[0].length,
        url: rule.url.replace(/\$(\d)/g, (_, i) => m[i] ?? ""),
      });
    }
  }
  all.sort((a, b) => a.start - b.start);
  let lastEnd = 0;
  return all.filter((m) => m.start >= lastEnd && ((lastEnd = m.end), true));
}

if (typeof module !== "undefined") module.exports = { DEFAULT_RULES, siteMatches, findMatches };
