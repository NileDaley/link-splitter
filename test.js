// Run: node test.js
const assert = require("node:assert");
const { DEFAULT_RULES, siteMatches, ruleError, activeRules, parseSites, findMatches } = require("./rules.js");

const [jira, ephemeral, ephemeralQa] = DEFAULT_RULES;
const split = "split";

// simple rules: * fills the link
assert.deepStrictEqual(findMatches("see TASK-12 and TASK-345.", [jira]), [
  { start: 4, end: 11, url: "https://issues.example.com/TASK-12", openIn: split, groups: ["12"] },
  { start: 16, end: 24, url: "https://issues.example.com/TASK-345", openIn: split, groups: ["345"] },
]);
assert.deepStrictEqual(findMatches("nothing here", [jira]), []);
assert.strictEqual(findMatches("(TASK-7).", [jira])[0].url, "https://issues.example.com/TASK-7");
assert.strictEqual(findMatches("XTASK-7", [jira]).length, 0); // word boundary
assert.strictEqual(findMatches("TASK-", [jira]).length, 0); // * needs at least one character

// literals are escaped: "." is a dot, not "any character"
const dot = { mode: "simple", sites: ["x.com"], match: "v1.*", link: "https://x.com/*" };
assert.strictEqual(findMatches("v1.2", [dot]).length, 1);
assert.strictEqual(findMatches("v1x2", [dot]).length, 0);

// several *, filled in order; a link with no * is a fixed URL
const two = { mode: "simple", sites: ["x.com"], match: "*/*", link: "https://x.com/*/pull/*" };
assert.strictEqual(findMatches("org/repo", [two])[0].url, "https://x.com/org/pull/repo");
assert.deepStrictEqual(findMatches("org/repo", [two])[0].groups, ["org", "repo"]);
const fixed = { mode: "simple", sites: ["x.com"], match: "HELP", link: "https://x.com/help" };
assert.strictEqual(findMatches("HELP me", [fixed])[0].url, "https://x.com/help");

// the ephemeral defaults, one rule each (no path support: the link stops at the host)
const eph = findMatches("Preview: https://pr-1845.preview.example.com.", [ephemeral, ephemeralQa]);
assert.strictEqual(eph[0].url, "https://pr-1845.preview.example.com");
const qa = findMatches("Preview: https://pr-1845.preview-qa.example.com.", [ephemeral, ephemeralQa]);
assert.strictEqual(qa[0].url, "https://pr-1845.preview-qa.example.com");
assert.strictEqual(findMatches("https://prod.example.com", [ephemeral, ephemeralQa]).length, 0);

// openIn
assert.strictEqual(findMatches("TASK-1", [{ ...jira, openIn: "tab" }])[0].openIn, "tab");
assert.strictEqual(findMatches("TASK-1", [{ ...jira, openIn: undefined }])[0].openIn, "split");

// regex rules (saved before simple mode, no `mode`) still work
assert.deepStrictEqual(findMatches("anything", [{ pattern: "x*", url: "u" }]), []); // zero-length ignored
const rules = [
  { sites: ["x.com"], pattern: "#(\\d+)", url: "https://x.com/issues/$1" },
  { sites: ["x.com"], pattern: "#\\d+ done", url: "https://x.com/never" },
];
assert.strictEqual(findMatches("fix #42", rules)[0].url, "https://x.com/issues/42");
assert.deepStrictEqual(findMatches("fix #42", rules)[0].groups, ["42"]);
assert.strictEqual(findMatches("#42 done", rules).length, 1);

// sites
assert(siteMatches(jira, "github.com"));
assert(siteMatches(jira, "gist.github.com"));
assert(!siteMatches(jira, "notgithub.com"));
assert.deepStrictEqual(parseSites("https://GitHub.com/foo, gitlab.com  x.io:8080"), ["github.com", "gitlab.com", "x.io"]);

// validation
assert.strictEqual(ruleError(jira), null);
assert(ruleError({ ...jira, match: "" }));
assert(ruleError({ ...jira, match: "***" }));
assert(ruleError({ ...jira, link: "" }));
assert(ruleError({ ...jira, link: "https://x/*/*" })); // more * than the text
assert(ruleError({ ...jira, sites: [] }));
const re = { sites: ["x.com"], pattern: "a", url: "u" };
assert.strictEqual(ruleError(re), null);
assert.strictEqual(ruleError({ ...re, pattern: "(" }), "Invalid regex: Unterminated group");
assert(ruleError({ ...re, pattern: "" }));
assert(ruleError({ ...re, url: "" }));

// active = enabled + valid + on this host
const all = [jira, { ...ephemeral, enabled: false }, { ...jira, match: "" }, { ...jira, sites: ["gitlab.com"] }];
assert.deepStrictEqual(activeRules(all, "github.com"), [jira]);

console.log("ok");
