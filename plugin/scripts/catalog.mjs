// The public server catalog. Only names listed here can ever appear on a shared
// page; every other server is shown there as "a private server".
//
// id: "Label" or id: ["Label", ...aliases]. An alias ending in * is a prefix.
const PUBLIC = {
  airtable: "Airtable", algolia: "Algolia", amplitude: "Amplitude", apify: "Apify", asana: "Asana",
  atlassian: ["Atlassian", "jira", "confluence", "rovo", "atlassian-rovo", "mcp-atlassian"],
  auth0: "Auth0", aws: ["AWS", "aws-*", "awslabs*"], axiom: "Axiom",
  azure: ["Azure", "azure-*"], bigquery: "BigQuery", bitbucket: "Bitbucket", blender: "Blender", box: "Box",
  "brave-search": ["Brave Search", "brave"], browserbase: ["Browserbase", "stagehand"],
  "browser-use": "Browser Use", buildkite: "Buildkite", calcom: ["Cal.com", "cal-com"], canva: "Canva",
  "chrome-devtools": ["Chrome DevTools", "chrome-devtools-*"], circleci: "CircleCI", clerk: "Clerk",
  clickhouse: "ClickHouse", clickup: "ClickUp", cloudflare: ["Cloudflare", "cloudflare-*", "cf-*"],
  cloudinary: "Cloudinary", coda: "Coda", contentful: "Contentful", context7: ["Context7", "context-7", "upstash-context7"],
  convex: "Convex", databricks: "Databricks", datadog: "Datadog", dbt: "dbt",
  "desktop-commander": "Desktop Commander", deepwiki: ["DeepWiki", "deep-wiki"], discord: "Discord", docker: ["Docker", "mcp-docker", "docker-*"],
  dropbox: "Dropbox", duckdb: ["DuckDB", "motherduck"], elasticsearch: ["Elasticsearch", "elastic"],
  elevenlabs: "ElevenLabs", everything: "Everything", exa: ["Exa", "exa-*"], excalidraw: "Excalidraw",
  expo: "Expo", fetch: "Fetch", figma: ["Figma", "figma-*", "framelink-figma"], filesystem: ["Filesystem", "fs"],
  firebase: "Firebase", firecrawl: ["Firecrawl", "firecrawl-*"], fireflies: "Fireflies", framer: "Framer",
  gamma: "Gamma", git: "Git", github: ["GitHub", "github-*"], gitlab: "GitLab", gitmcp: ["GitMCP", "git-mcp"],
  gmail: ["Gmail", "google-gmail"], "google-analytics": ["Google Analytics", "ga4"],
  "google-calendar": ["Google Calendar", "gcal"], "google-docs": "Google Docs",
  "google-drive": ["Google Drive", "gdrive"], "google-maps": "Google Maps", "google-sheets": "Google Sheets",
  "google-slides": "Google Slides", "google-workspace": ["Google Workspace", "workspace-mcp"],
  grafana: "Grafana", granola: "Granola", graphiti: "Graphiti", heroku: "Heroku", honeycomb: "Honeycomb",
  hubspot: "HubSpot", "hugging-face": ["Hugging Face", "huggingface", "hf", "hf-mcp"], intercom: "Intercom",
  jetbrains: "JetBrains", kubernetes: ["Kubernetes", "k8s"], langfuse: "Langfuse", langsmith: "LangSmith",
  launchdarkly: "LaunchDarkly", linear: ["Linear", "linear-*"], magic: ["21st.dev Magic", "21st-dev-magic"],
  mapbox: "Mapbox", memory: "Memory", meshy: ["Meshy", "meshy-ai"], "microsoft-365": ["Microsoft 365", "ms-365", "m365", "outlook"],
  "microsoft-learn": ["Microsoft Learn", "microsoft-docs"], miro: "Miro", mixpanel: "Mixpanel", monday: ["monday.com", "monday-com"],
  mongodb: "MongoDB", mysql: "MySQL", n8n: ["n8n", "n8n-*"], neo4j: "Neo4j", neon: "Neon", netlify: "Netlify",
  "next-devtools": "Next.js DevTools", notion: ["Notion", "notion-*"], nuxt: "Nuxt", obsidian: ["Obsidian", "mcp-obsidian"],
  "openai-docs": ["OpenAI Docs", "openaideveloperdocs"], openscad: "OpenSCAD", paddle: "Paddle",
  pagerduty: "PagerDuty", paypal: "PayPal", perplexity: ["Perplexity", "perplexity-ask"], pinecone: "Pinecone",
  plaid: "Plaid", planetscale: "PlanetScale", playwright: ["Playwright", "playwright-*"], postgres: ["Postgres", "postgresql", "postgres-*"],
  posthog: "PostHog", postman: "Postman", prisma: ["Prisma", "prisma-*"], puppeteer: "Puppeteer", qdrant: "Qdrant",
  railway: "Railway", raycast: "Raycast", redis: "Redis", ref: ["Ref", "ref-tools"], render: "Render", replicate: "Replicate",
  resend: "Resend", salesforce: "Salesforce", sanity: "Sanity", semgrep: "Semgrep",
  sentry: ["Sentry", "sentry-*"], "sequential-thinking": ["Sequential Thinking", "sequentialthinking"],
  serena: "Serena", shadcn: ["shadcn", "shadcn-ui"], shopify: ["Shopify", "shopify-*"], slack: ["Slack", "slack-*"],
  snowflake: "Snowflake", snyk: "Snyk", sonarqube: "SonarQube", spotify: "Spotify", sqlite: "SQLite", square: "Square",
  storybook: "Storybook", stripe: "Stripe", supabase: ["Supabase", "supabase-*"], svelte: "Svelte",
  "task-master": ["Task Master", "task-master-ai", "taskmaster-ai"], tavily: ["Tavily", "tavily-*"],
  telegram: "Telegram", terraform: "Terraform", time: "Time", todoist: "Todoist", trello: "Trello",
  turso: "Turso", twilio: "Twilio", typeform: "Typeform", unity: ["Unity", "unity-*"], upstash: "Upstash",
  vercel: ["Vercel", "vercel-*"], webflow: "Webflow", whatsapp: "WhatsApp", wix: "Wix", wordpress: "WordPress",
  xcode: ["Xcode", "xcodebuildmcp", "xcodebuild"], youtube: "YouTube", zapier: "Zapier", zendesk: "Zendesk", zoom: "Zoom",
  accuweather: "AccuWeather", "claude-docs": "Claude Docs", "claude-platform-docs": "Claude Platform Docs",
  // Browser and screen tools that ship with an agent. People choose to use these, so they rank.
  "claude-browser": ["Claude's browser", "claude-preview"], "claude-visuals": "Claude's visuals", "claude-in-chrome": "Claude in Chrome", "cursor-browser": ["Cursor's browser", "cursor-ide-browser", "cursor-browser-extension"], "computer-use": "Computer use",
  "ios-simulator": ["iOS Simulator", "claude-code-ios-simulator"],
};

// Housekeeping servers the app itself wires in (session titles, panes, plan updates).
// Nobody installed them, so they are counted apart and left out of every figure.
const HOUSEKEEPING = [
  "mcp-wrapped",
  "ccd-*", "claude-artifacts", "claude-code-remote", "codex-app", "creative-widgets", "cua-repl", "cursor-*",
  "ide", "mcp-registry", "node-repl", "scheduled-tasks", "skills", "terminal", "visualize", "cowork",
  "codex-apps", "session-info", "plugins",
];

/** Tools of those servers that open an MCP App, for when no tool list says so. Such a call is something the person saw, so it counts. */
export const BUILT_IN = new Set(["visualize\nshow_widget"]);

// The apps it can read, by the id a shared page uses.
export const AGENTS = {
  "claude-code": "Claude Code", cowork: "Claude Cowork", codex: "Codex", cursor: "Cursor", vscode: "VS Code", copilot: "Copilot CLI", antigravity: "Antigravity",
  goose: "Goose", kiro: "Kiro", opencode: "OpenCode", hermes: "Hermes", cline: "Cline", roo: "Roo Code",
  gemini: "Gemini CLI", grok: "Grok", openclaw: "OpenClaw", kilo: "Kilo Code", qwen: "Qwen Code", kimi: "Kimi Code", droid: "Droid", amp: "Amp", crush: "Crush", continue: "Continue",
};

const exact = new Map(), prefixes = [];
const add = (alias, id) => alias.endsWith("*") ? prefixes.push([alias.slice(0, -1), id]) : exact.set(alias, id);
export const LABELS = {};
for (const [id, v] of Object.entries(PUBLIC)) {
  const [label, ...aliases] = [].concat(v);
  LABELS[id] = label;
  for (const a of [id, slug(label), ...aliases]) add(a, id);
}
prefixes.sort((a, b) => b[0].length - a[0].length);

export function slug(s) {
  return s.normalize("NFKD").toLowerCase().replace(/['’.®™]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Raw server name from a transcript → { key, id, label, housekeeping }. id is null when the server is not public. */
export function resolveServer(raw, connectorNames = {}) {
  let name = raw;
  if (UUID.test(name)) {
    name = connectorNames[name.toLowerCase()];
    if (!name) return { key: raw.toLowerCase(), id: null, label: "Unnamed connector", housekeeping: false };
  }
  // plugin_<plugin>_<server> (Claude Code), plugin:<plugin>:<server>, plugin-<plugin>-<server> (Cursor), claude_ai_<name>
  let m;
  if ((m = /^plugin[_:](.+)[_:]([^_:]+)$/.exec(name))) name = m[2];
  else if (/^plugin-/.test(name)) name = name.slice(7).replace(/^(.+)-\1$/, "$1");
  name = name.replace(/^claude[_. ]ai[_ ]/i, "");
  // A server that gets a new random ending each time it starts is still one server.
  name = name.replace(/^(.*[a-z]{3,}.*?)[-_]?(?=[0-9a-f]*\d[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{8}$/, "$1");
  const s = slug(name);
  const tries = [s, s.replace(/-(mcp-server|mcp|server|remote|local|official)$/, ""), s.replace(/^(mcp-server|mcp|server)-/, "")];
  tries.push(tries[2].replace(/-(mcp-server|mcp|server)$/, ""));
  if (s !== "mcp-skills" && !tries.some((t) => exact.has(t)) && tries.some((t) => HOUSEKEEPING.some((h) => h.endsWith("*") ? t.startsWith(h.slice(0, -1)) : t === h)))
    return { key: s, id: s === "visualize" ? "claude-visuals" : null, label: s === "visualize" ? LABELS["claude-visuals"] : name, housekeeping: true };
  let id = tries.map((t) => exact.get(t)).find(Boolean);
  id ??= tries.flatMap((t) => prefixes.filter(([p]) => t.startsWith(p))).map(([, i]) => i)[0];
  // Cursor's plugin-<plugin>-<server> has no separator, so fall back to the plugin's own name.
  if (!id && /^plugin-/.test(raw)) id = [...exact.keys()].filter((k) => k.length > 3 && s.startsWith(k + "-")).sort((a, b) => b.length - a.length).map((k) => exact.get(k))[0];
  return id ? { key: id, id, label: LABELS[id], housekeeping: false } : { key: s || raw, id: null, label: name, housekeeping: false };
}

// What a tool does, read from its name alone. Checked in order, first word that matches wins.
/** What a call can use besides the tool itself. Apps come first: the page is about them. */
export const FEATURES = ["apps", "skills", "events", "tasks", "elicitation", "resources", "prompts", "files", "filesystem", "cards"];
/** The features that are MCP extensions. The others are part of the protocol itself. */
export const EXTENSIONS = ["apps", "skills", "events", "tasks", "files", "filesystem", "cards"];
export const FEATURE_TEXT = { apps: "Apps", skills: "Skills", events: "Events", tasks: "Tasks", elicitation: "Elicitation", resources: "Resources", prompts: "Prompts", files: "File uploads", filesystem: "Filesystem", cards: "Server Cards" };
/** "9 servers sign in through Claude or ChatGPT, 4 with a key or token. 6 ask for no sign-in, 2 of them on this computer." */
export function signInLine(kinds) {
  const n = (k) => kinds.find((x) => x.k === k)?.n ?? 0, open = n("none") + n("local"), here = n("local");
  const ways = [["account", "through Claude or ChatGPT"], ["key", "with a key or token"], ["oauth", "with OAuth"]].filter(([k]) => n(k)).sort((a, b) => n(b[0]) - n(a[0])).map(([k, text], i) => `${n(k)}${i ? "" : ` server${n(k) === 1 ? " signs" : "s sign"} in`} ${text}`);
  return [ways.length && `${ways.length > 1 ? `${ways.slice(0, -1).join(", ")} and ${ways.at(-1)}` : ways[0]}.`, open && `${open}${ways.length ? "" : ` server${open === 1 ? "" : "s"}`} ask${open === 1 ? "s" : ""} for no sign-in${here ? (here === open ? `, ${open === 1 ? "and runs" : "all"} on this computer` : `, ${here} of them on this computer`) : ""}.`].filter(Boolean).join(" ");
}
// Agents without an MCP extension of their own can get it from a plugin, which offers it as tools. Copies inside another plugin put a prefix on the name.
const BRIDGES = [["skills", /(^|_)(load_skill|read_[a-z]+_skill)$/], ["events", /(^|_)watch_event$/], ["tasks", /(^|_)run_task$/, /task/i], ["elicitation", /(^|_)reply_to_task_(text|choice)$/], ["resources", /^read_resource$/], ["files", /(^|_)call_file_tool$/], ["cards", /(^|_)discover_mcp_servers$/]];
/** The MCP feature a tool stands in for, if any. */
export const bridged = (server, tool) => BRIDGES.find(([, t, s]) => t.test(tool) && (!s || s.test(server)))?.[0];
export const ACTIONS = ["look", "search", "drive", "run", "make", "change", "remove", "talk"];
const WORDS = {
  look: "get list read fetch view show snapshot screenshot inspect describe check status logs console network look open load download retrieve export info whoami context resolve count lookup wait tabs page pages messages requests schema analyze",
  search: "search find query grep ask discover suggest explore",
  drive: "click type press key navigate scroll hover drag drop fill select tap swipe computer mouse resize handle back forward form focus attach launch control batch",
  run: "run exec execute evaluate eval call invoke trigger start stop js javascript shell bash build deploy test sql script code render sequentialthinking",
  make: "create add new make generate write insert upload publish import append draft save copy duplicate register draw compose",
  change: "update edit set modify patch replace move rename change apply merge assign resolve toggle enable disable label mark sync",
  remove: "delete remove clear trash archive close cancel unwatch unsubscribe drop destroy",
  talk: "send reply post comment message notify share respond react forward invite",
};
const wordTo = new Map();
for (const a of [...ACTIONS].reverse()) for (const w of WORDS[a].split(" ")) wordTo.set(w, a);
export function actionOf(tool) {
  const words = tool.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/);
  for (const w of words) { const a = wordTo.get(w) ?? wordTo.get(w.replace(/s$/, "")); if (a) return a; }
  return "run";
}
