// What GitHub adds to the work found in the copies on this computer. The answers here are made up, and nothing is asked.
import test from "node:test";
import assert from "node:assert/strict";
import { activity, roles, together } from "../plugin/scripts/github.mjs";
import { roles as read } from "../page/maintainers.mjs";

const open = { name: "spec", isPrivate: false }, hidden = { name: "secret", isPrivate: true }, asked = [];
const on = (login) => `- [Name](https://github.com/${login})`, LIST = ["# MCP Maintainers", "## Lead Maintainers", on("lead"), "## Core Maintainers", on("core"), "## Emeritus", `${on("early")} (Co-Inventor)`, "## Release Managers", "### 2027-03-30 Release", `${on("lead")} (Primary)`, `${on("someone")} (Secondary)`,
  "## SDK Maintainers", "### Go SDK", on("some-one"), on("busy"), "#### Go SDK Emeritus", on("core"), "## Project Maintainers", "### MCPB (Model Context Protocol Bundle)", on("busy"), "### Registry", on("busy"), on("some-one"), "## Community Moderators", on("busy"), "## Working Group & Interest Group Maintainers", "### Agents Interest Group", `${on("busy")} - An app`, "## About This Document", "See [this](https://github.com/some-one)."].join("\r\n");
const list = (nodes, next) => ({ pageInfo: { hasNextPage: Boolean(next), endCursor: next ?? null }, nodes }), pull = (number, repository = open) => ({ occurredAt: "2026-05-04T12:00:00Z", pullRequest: { number, title: `Pull ${number}`, repository } });
const answer = async (q) => {
  asked.push(q); const mine = (x) => ({ viewer: { contributionsCollection: x } });
  if (q.includes("organization(login")) return { viewer: { id: "me", login: "Some-One" }, organization: { id: "org" } };
  if (q.includes("commitContributionsByRepository")) return mine({ commitContributionsByRepository: [{ repository: open }, { repository: hidden }] });
  if (q.includes("history(")) return { repository: { ...open, defaultBranchRef: { target: { history: list([{ oid: "aaa", committedDate: "2026-05-02T12:00:00Z", messageHeadline: "feat: one (#7)", associatedPullRequests: { nodes: [{ number: 7, title: "x" }] } }, { oid: "bbb", committedDate: "2026-05-01T12:00:00Z", messageHeadline: "straight to main", associatedPullRequests: { nodes: [] } }]) } } } };
  if (q.includes("pullRequestReviewContributions")) return mine({ pullRequestReviewContributions: q.includes("after") ? list([pull(3), pull(2)]) : list([pull(1), pull(2), pull(9, hidden)], "more") });
  if (q.includes("pullRequestContributions")) return mine({ pullRequestContributions: list([pull(7)]) });
  const said = (number, createdAt, login = "modelcontextprotocol") => ({ number, title: `Talk ${number}`, createdAt, repository: { ...open, owner: { login } } });
  if (q.includes("repositoryDiscussions(")) return { viewer: { repositoryDiscussions: list([said(20, "2026-03-01T12:00:00Z"), said(5, "2025-03-01T12:00:00Z")], "older") } };
  if (q.includes("repositoryDiscussionComments(")) return { viewer: { repositoryDiscussionComments: { pageInfo: { hasPreviousPage: !q.includes("before"), startCursor: "back" }, nodes: (q.includes("before") ? [said(22, "2026-02-01T12:00:00Z"), said(5, "2025-04-01T12:00:00Z")] : [said(20, "2026-03-02T12:00:00Z"), said(21, "2026-03-03T12:00:00Z", "someone-else")]).map(({ createdAt, ...discussion }) => ({ createdAt, discussion })) } } };
  return null;
};
const online = await activity(2026, { ask: answer, list: read(LIST) });

test("lists commits, pull requests and reviews, page by page, and leaves out what isn't public", () => {
  assert.deepEqual(online.repos.map((r) => r.name), ["spec"]); const [r] = online.repos; assert.deepEqual(r.commits.map((c) => [c.h, c.t, c.pr]), [["aaa", "feat: one", 7], ["bbb", "straight to main", undefined]]);
  assert.deepEqual([r.pulls.length, r.reviews.map((x) => x.pr), r.issues], [1, [1, 2, 3], []]); assert.ok(!asked.some((q) => q.includes("secret")));
});
test("a discussion counts once, whether started or joined, and only in the year and in MCP's repositories", () => {
  assert.deepEqual(online.repos[0].discussions.map((x) => x.pr).sort(), [20, 22]); assert.equal(asked.filter((q) => q.includes("repositoryDiscussions(")).length, 1, "stops at the year before");
});
test("the public list of maintainers gives their role, and is not asked about anybody", () => {
  assert.deepEqual(online.roles, ["Maintainer, Go SDK and Registry"]); assert.ok(!asked.some((q) => /some-one/i.test(q)));
  assert.deepEqual(["LEAD", "core", "early", "busy", "someone", "some", "nobody"].map((x) => roles(x, read(LIST))), [["Lead maintainer"], ["Core maintainer", "Maintainer emeritus, Go SDK"], ["Maintainer emeritus"], ["Community moderator", "Maintainer, Go SDK, MCPB and 2 more"], [], [], []]);
  assert.deepEqual([roles("constructor"), roles(undefined), roles("nobody-by-this-name-1")], [[], [], []]); assert.deepEqual(read("not a list"), {}); assert.equal(roles("dsp-ant")[0], "Lead maintainer", "the copy in the package"); assert.deepEqual(together(null, online).roles, online.roles); assert.ok(!("roles" in together(null, { ...online, roles: [] }))); assert.doesNotMatch(JSON.stringify(together(null, online)), /some-one/i);
});
test("a commit found in both places counts once", () => {
  const local = { n: 2, repos: [{ name: "spec", n: 2, list: [{ h: "bbb", t: "straight to main", d: "2026-05-01" }, { h: "ccc", t: "helped", d: "2026-05-03" }] }] }, both = together(local, online);
  assert.deepEqual([both.n, both.repos[0].list.map((c) => c.h), both.github], [3, ["bbb", "aaa", "ccc"], { pulls: 1, reviews: 3, issues: 0, discussions: 2 }]); assert.equal(together(local, null), local);
  assert.equal(together(null, { repos: [{ name: "spec", commits: [], pulls: [], reviews: [], issues: [{ t: "bug", pr: 1, d: "2026-05-01" }], discussions: [] }] }), null, "only an issue"); assert.equal(together(null, null), null);
});
test("no answer is no activity", async () => { assert.equal(await activity(2026, { ask: async () => null }), null); assert.equal(await activity(2026, { env: { PATH: "/nowhere" } }), null); });
