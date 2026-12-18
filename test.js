// Run: node test.js
const assert = require("node:assert");
const { DEFAULT_RULES, siteMatches, ruleError, activeRules, parseSites, findMatches } = require("./rules.js");

const [ticket] = DEFAULT_RULES;
const split = "split";

// simple rules: * fills the link
assert.deepStrictEqual(findMatches("see TASK-12 and TASK-345.", [ticket]), [
  { start: 4, end: 11, url: "https://issues.example.com/TASK-12", openIn: split, groups: ["12"] },
  { start: 16, end: 24, url: "https://issues.example.com/TASK-345", openIn: split, groups: ["345"] },
]);
assert.deepStrictEqual(findMatches("nothing here", [ticket]), []);
assert.strictEqual(findMatches("(TASK-7).", [ticket])[0].url, "https://issues.example.com/TASK-7");
assert.strictEqual(findMatches("XTASK-7", [ticket]).length, 0); // word boundary
assert.strictEqual(findMatches("TASK-", [ticket]).length, 0); // * needs at least one character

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

// a link with no path stops at the host; trailing punctuation is left out
const host = { mode: "simple", sites: ["x.com"], match: "https://pr-*.preview.x.com", link: "https://pr-*.preview.x.com" };
assert.strictEqual(findMatches("Preview: https://pr-1845.preview.x.com.", [host])[0].url, "https://pr-1845.preview.x.com");
assert.strictEqual(findMatches("https://prod.x.com", [host]).length, 0);

// openIn
assert.strictEqual(findMatches("TASK-1", [{ ...ticket, openIn: "tab" }])[0].openIn, "tab");
assert.strictEqual(findMatches("TASK-1", [{ ...ticket, openIn: undefined }])[0].openIn, "split");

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
assert(siteMatches(ticket, "github.com"));
assert(siteMatches(ticket, "gist.github.com"));
assert(!siteMatches(ticket, "notgithub.com"));
assert.deepStrictEqual(parseSites("https://GitHub.com/foo, gitlab.com  x.io:8080"), ["github.com", "gitlab.com", "x.io"]);

// validation
assert.strictEqual(ruleError(ticket), null);
assert(ruleError({ ...ticket, match: "" }));
assert(ruleError({ ...ticket, match: "***" }));
assert(ruleError({ ...ticket, link: "" }));
assert(ruleError({ ...ticket, link: "https://x/*/*" })); // more * than the text
assert(ruleError({ ...ticket, sites: [] }));
const re = { sites: ["x.com"], pattern: "a", url: "u" };
assert.strictEqual(ruleError(re), null);
assert.strictEqual(ruleError({ ...re, pattern: "(" }), "Invalid regex: Unterminated group");
assert(ruleError({ ...re, pattern: "" }));
assert(ruleError({ ...re, url: "" }));

// active = enabled + valid + on this host
const all = [ticket, { ...ticket, enabled: false }, { ...ticket, match: "" }, { ...ticket, sites: ["gitlab.com"] }];
assert.deepStrictEqual(activeRules(all, "github.com"), [ticket]);

console.log("ok");
