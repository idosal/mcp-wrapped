// How to add this to each app, in the fewest steps the app allows: a link it opens by itself, a file it installs, or a command to paste.
// What is pasted also asks for the page, so there is nothing left to type.
const REPO = "idosal/mcp-wrapped", NAME = "mcp-wrapped", PACKAGE = "@idosal/mcp-wrapped", server = { command: "npx", args: ["-y", PACKAGE, "--mcp"] }, q = encodeURIComponent, json = JSON.stringify(server), ASK = "Open my MCP Wrapped";
export const RUN = `npx ${PACKAGE}`;
export const APPS = [
  { app: "Claude Code", paste: `claude plugin install ${NAME} --marketplace ${REPO}\nclaude "${ASK}"` },
  { app: "Claude Desktop", file: `/${NAME}.mcpb`, then: "Open the file you just got and say yes, then ask Claude: “Open my MCP Wrapped”." },
  { app: "Codex", paste: `codex plugin marketplace add ${REPO}\ncodex plugin add ${NAME}@${NAME}\ncodex "${ASK}"` },
  { app: "Grok Build (Cursor)", link: `cursor://anysphere.cursor-deeplink/mcp/install?name=${NAME}&config=${q(btoa(json))}` },
  { app: "VS Code", link: `vscode:mcp/install?${q(JSON.stringify({ name: NAME, ...server }))}` },
  { app: "Copilot CLI", paste: `copilot plugin marketplace add ${REPO}\ncopilot plugin install ${NAME}@${NAME}\ncopilot -i "${ASK}"` },
  { app: "Goose", link: `goose://extension?cmd=npx&arg=-y&arg=${q(PACKAGE)}&arg=--mcp&timeout=300&id=${NAME}&name=${q("MCP Wrapped")}&description=${q("Your year in MCP")}` },
  { app: "Kiro", link: `https://kiro.dev/launch/mcp/add?name=${NAME}&config=${q(json)}` },
];
