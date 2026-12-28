// What GitHub knows about this person's work in MCP's own repositories. It asks with the gh command they are signed in to,
// and only about themselves. Without gh, or without an answer, the page has what the copies on this computer say.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { day } from "./contrib.mjs";

const ORG = "modelcontextprotocol", PAGES = 10;
const gh = (env, signal) => (query) => new Promise((done) => {
  const p = spawn("gh", ["api", "graphql", "-F", "query=@-"], { env: { ...env, GH_HOST: "github.com", GH_PROMPT_DISABLED: "1", GH_NO_UPDATE_NOTIFIER: "1", NO_COLOR: "1" }, stdio: ["pipe", "pipe", "ignore"], windowsHide: true, timeout: 15000, signal });
  let out = ""; p.stdout.setEncoding("utf8").on("data", (d) => (out += d)); p.on("error", () => done(null)); p.stdin.on("error", () => {}); p.stdin.end(query);
  p.on("close", () => { try { done(JSON.parse(out).data ?? null); } catch { done(null); } });
});

/** What MCP's public list of maintainers says about one person. The package comes with a copy of it, from when it was released. */
export function roles(login, list) {
  try { list ??= JSON.parse(readFileSync(new URL("./maintainers.json", import.meta.url), "utf8")); } catch { return []; }
  const who = String(login ?? "").toLowerCase(); return Object.hasOwn(list, who) ? list[who] : [];
}

/** { repos: [{ name, commits, pulls, reviews, issues, discussions }] }, each a list of { t, d } with a number or a hash, and roles. Null when GitHub can't be asked. */
export async function activity(year, { env = process.env, signal, ask = gh(env, signal), list } = {}) {
  const who = await ask(`query { viewer { id login } organization(login: "${ORG}") { id } }`); if (!who?.viewer?.id || !who.organization?.id) return null;
  const text = JSON.stringify, from = text(`${year}-01-01T00:00:00Z`), to = text(`${year}-12-31T23:59:59Z`), repos = new Map(), date = (time) => day(Date.parse(time) / 1000);
  // Repositories that are not public stay out of it.
  const put = (kind, repo, id, item) => { if (!repo || repo.isPrivate) return; if (!repos.has(repo.name)) repos.set(repo.name, { name: repo.name, commits: new Map(), pulls: new Map(), reviews: new Map(), issues: new Map(), discussions: new Map() }); const all = repos.get(repo.name)[kind]; if (!all.has(id)) all.set(id, item); };
  const every = async (query, pick) => { for (let page = 0, after = null; page < PAGES; page++) { const list = pick(await ask(query(after ? `, after: ${text(after)}` : ""))); if (!list) return; for (const x of list.nodes ?? []) if (x) list.each(x); if (!list.pageInfo?.hasNextPage) return; after = list.pageInfo.endCursor; } };
  const mine = (inside) => `query { viewer { contributionsCollection(from: ${from}, to: ${to}, organizationID: ${text(who.organization.id)}) { ${inside} } } }`, more = "pageInfo { hasNextPage endCursor }", on = "repository { name isPrivate }";
  const kind = (name, field, item) => every((after) => mine(`${field}(first: 100${after}) { ${more} nodes { occurredAt ${item} { number title ${on} } } }`), (d) => { const l = d?.viewer?.contributionsCollection?.[field]; return l && { ...l, each: (x) => x[item] && put(name, x[item].repository, x[item].number, { t: x[item].title, pr: x[item].number, d: date(x.occurredAt) }) }; });
  // Discussions they started or replied in. GitHub lists these for all of GitHub, so this goes back from the newest until the year is over.
  const talk = async (field, order, next, pick) => { for (let page = 0, at = null; page < PAGES; page++) {
    const l = (await ask(`query { viewer { ${field}(${order}${at ? `, ${next}: ${text(at)}` : ""}) { pageInfo { hasNextPage endCursor hasPreviousPage startCursor } nodes { createdAt ${pick} } } } }`))?.viewer?.[field]; if (!l) return; const nodes = (l.nodes ?? []).filter(Boolean);
    for (const x of nodes) { const it = x.discussion ?? x; if (it.repository?.owner?.login?.toLowerCase() === ORG && x.createdAt.startsWith(String(year))) put("discussions", it.repository, it.number, { t: it.title, pr: it.number, d: date(x.createdAt) }); }
    at = next === "before" ? l.pageInfo?.hasPreviousPage && l.pageInfo.startCursor : l.pageInfo?.hasNextPage && l.pageInfo.endCursor; if (!at || nodes.some((x) => x.createdAt < `${year}`)) return;
  } }, thread = "number title repository { name isPrivate owner { login } }";
  const landed = async () => {
    const d = await ask(mine(`commitContributionsByRepository(maxRepositories: 25) { ${on} }`)), names = (d?.viewer?.contributionsCollection?.commitContributionsByRepository ?? []).map((x) => x.repository).filter((r) => r && !r.isPrivate).map((r) => r.name);
    await Promise.all(names.map((name) => every((after) => `query { repository(owner: "${ORG}", name: ${text(name)}) { name isPrivate defaultBranchRef { target { ... on Commit { history(first: 100${after}, author: { id: ${text(who.viewer.id)} }, since: ${from}, until: ${to}) { ${more} nodes { oid committedDate messageHeadline associatedPullRequests(first: 1) { nodes { number title } } } } } } } } }`,
      (r) => { const l = r?.repository?.defaultBranchRef?.target?.history; return l && { ...l, each: (c) => { const pull = c.associatedPullRequests?.nodes?.[0], [, title, number] = /^(.*?)\s*\(#(\d+)\)\s*$/.exec(c.messageHeadline) ?? []; put("commits", r.repository, c.oid, { h: c.oid, t: title || pull?.title || c.messageHeadline, ...((number || pull) && { pr: +(number ?? pull.number) }), d: date(c.committedDate) }); } }; })));
  };
  await Promise.all([landed(), kind("pulls", "pullRequestContributions", "pullRequest"), kind("reviews", "pullRequestReviewContributions", "pullRequest"), kind("issues", "issueContributions", "issue"),
    talk("repositoryDiscussions", "first: 100, orderBy: { field: CREATED_AT, direction: DESC }", "after", thread), talk("repositoryDiscussionComments", "last: 100", "before", `discussion { ${thread} }`)]);
  return { roles: roles(who.viewer.login, list), repos: [...repos.values()].map((r) => ({ name: r.name, ...Object.fromEntries(["commits", "pulls", "reviews", "issues", "discussions"].map((k) => [k, [...r[k].values()]])) })) };
}

/** What the copies on this computer say, with what GitHub adds. A commit counts once. Someone who only opened issues or joined discussions didn't build it. */
export function together(local, online) {
  if (!online) return local;
  const repos = new Map(), at = (name) => { const k = name.toLowerCase(); if (!repos.has(k)) repos.set(k, { name: k, list: new Map(), pulls: [], reviews: [], issues: [], discussions: [] }); return repos.get(k); }, early = (a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  for (const r of local?.repos ?? []) for (const c of r.list) at(r.name).list.set(c.h, c);
  for (const r of online.repos) { const to = at(r.name); for (const c of r.commits) if (!to.list.has(c.h)) to.list.set(c.h, c); for (const k of ["pulls", "reviews", "issues", "discussions"]) to[k] = [...r[k]].sort(early); }
  const all = [...repos.values()].map((r) => ({ ...r, n: r.list.size, list: [...r.list.values()].sort(early) })).filter((r) => r.n + r.pulls.length + r.reviews.length + r.issues.length + r.discussions.length).sort((a, b) => b.n - a.n || b.reviews.length + b.pulls.length - a.reviews.length - a.pulls.length || (a.name < b.name ? -1 : 1));
  const sum = (k) => all.reduce((a, r) => a + r[k].length, 0);
  return sum("list") + sum("pulls") + sum("reviews") ? { n: sum("list"), repos: all, github: { pulls: sum("pulls"), reviews: sum("reviews"), issues: sum("issues"), discussions: sum("discussions") }, ...(online.roles?.length && { roles: online.roles }) } : null;
}
