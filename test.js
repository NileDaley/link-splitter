// Run: node test.js
const assert = require("node:assert");
const { DEFAULT_RULES, siteMatches, findMatches } = require("./rules.js");

assert.deepStrictEqual(findMatches("see TASK-12 and TASK-345.", DEFAULT_RULES), [
  { start: 4, end: 11, url: "https://issues.example.com/TASK-12" },
  { start: 16, end: 24, url: "https://issues.example.com/TASK-345" },
]);
assert.deepStrictEqual(findMatches("nothing here", DEFAULT_RULES), []);

// groups, and overlapping rules keep only the first match
const rules = [
  { sites: ["x.com"], pattern: "#(\\d+)", url: "https://x.com/issues/$1" },
  { sites: ["x.com"], pattern: "#\\d+ done", url: "https://x.com/never" },
];
assert.strictEqual(findMatches("fix #42", rules)[0].url, "https://x.com/issues/42");
assert.strictEqual(findMatches("#42 done", rules).length, 1);

assert(siteMatches(DEFAULT_RULES[0], "github.com"));
assert(siteMatches(DEFAULT_RULES[0], "gist.github.com"));
assert(!siteMatches(DEFAULT_RULES[0], "notgithub.com"));

console.log("ok");
