# MCP Wrapped

Your year in MCP: which servers your agents called, when, and how often. It reads the history your AI apps already keep on your computer and turns it into one page, where every dot is a real call.

>[!NOTE]
>This is an unofficial community project, not affiliated with MCP.

[![The page being played with: the dots write the year and scatter, become the MCP logo, the servers, the months and a heap of sand, and end up on a card to share](docs/teaser.webp)](https://mcpwrapped.dev)

**Your history stays on your computer.** Once downloaded, `npx @idosal/mcp-wrapped` works with the network off. There is no account, no tracking and no upload, and no AI reads your history. A page goes online only if you press **Publish** yourself. The plugin also adds a short summary of your numbers to the chat. See [Privacy](#privacy).

## Get yours

Paste this into a terminal, or ask your agent to run it. It takes Node.js 18.17 or newer.

```
npx @idosal/mcp-wrapped
```

The page opens in your browser and fills in while it reads. It's saved as `mcp-wrapped-<year>.html` in your home folder.

### In your AI app

The plugin opens the same page in the chat, as an [MCP App](https://modelcontextprotocol.io/extensions/apps/overview). A terminal can't show apps, so there it opens your browser.

**One click**, then ask for your MCP Wrapped:

| App | |
| --- | --- |
| Claude Desktop | [Download this file](https://mcpwrapped.dev/mcp-wrapped.mcpb), open it and say yes |
| Grok Build (Cursor) | [Install in Grok Build](https://cursor.com/install-mcp?name=mcp-wrapped&config=eyJjb21tYW5kIjoibnB4IiwiYXJncyI6WyIteSIsIkBpZG9zYWwvbWNwLXdyYXBwZWQiLCItLW1jcCJdfQ%3D%3D) |
| VS Code | [Install in VS Code](https://vscode.dev/redirect?url=vscode%3Amcp%2Finstall%3F%257B%2522name%2522%253A%2522mcp-wrapped%2522%252C%2522command%2522%253A%2522npx%2522%252C%2522args%2522%253A%255B%2522-y%2522%252C%2522%2540idosal%252Fmcp-wrapped%2522%252C%2522--mcp%2522%255D%257D) |
| Kiro | [Install in Kiro](https://kiro.dev/launch/mcp/add?name=mcp-wrapped&config=%7B%22command%22%3A%22npx%22%2C%22args%22%3A%5B%22-y%22%2C%22%40idosal%2Fmcp-wrapped%22%2C%22--mcp%22%5D%7D) |
| Goose | Its button on [mcpwrapped.dev](https://mcpwrapped.dev) |

**One paste into a terminal**, which also opens your page:

Claude Code

```
claude plugin install mcp-wrapped --marketplace idosal/mcp-wrapped
claude "Open my MCP Wrapped"
```

Codex

```
codex plugin marketplace add idosal/mcp-wrapped
codex plugin add mcp-wrapped@mcp-wrapped
codex "Open my MCP Wrapped"
```

Copilot CLI

```
copilot plugin marketplace add idosal/mcp-wrapped
copilot plugin install mcp-wrapped@mcp-wrapped
copilot -i "Open my MCP Wrapped"
```

Any other app that shows MCP Apps can run it from its settings:

```json
{
  "mcpServers": {
    "mcp-wrapped": { "command": "npx", "args": ["-y", "@idosal/mcp-wrapped", "--mcp"] }
  }
}
```

### Options

| Option | |
| --- | --- |
| `--year 2025` | Another year |
| `--out <file>` | Save the page somewhere else |
| `--no-open` | Don't open it |
| `--no-apps` | Leave out the MCP Apps and what they showed you |
| `--ask-github` | Add your pull requests, reviews, issues and discussions in MCP's own repositories, and your role if you are on its [list of maintainers](https://github.com/modelcontextprotocol/modelcontextprotocol/blob/main/MAINTAINERS.md). It uses the `gh` command you are signed in to. |
| `--ask-servers` | Get the pages of the MCP Apps you used from the servers in your settings, so you can open them again |
| `--server <url>` | Ask this MCP server too |
| `--json` | Print the numbers instead |
| `--mcp` | Run as an MCP server |

The plugin does what `--ask-github` and `--ask-servers` do by itself.

## What it reads

The history that Claude Code, Claude Cowork, Codex, Cursor (now Grok Build), VS Code, Copilot CLI, Antigravity, Goose, Kiro, OpenCode, Hermes, Cline, Roo Code, Gemini CLI, Grok, OpenClaw, Kilo Code, Qwen Code, Kimi Code, Droid, Amp, Crush and Continue keep on your computer.

<details>
<summary>Where it looks</summary>

| App | Where |
| --- | --- |
| Claude Code | `~/.claude/projects` |
| Claude Cowork | `Claude/local-agent-mode-sessions` * |
| Codex | `~/.codex/sessions`, `~/.codex/archived_sessions` |
| Cursor | `Cursor/User/globalStorage/state.vscdb` *, `~/.cursor/projects`, `~/.cursor/chats` |
| VS Code | `Code/User` *, also Insiders and VSCodium |
| Copilot CLI | `~/.copilot/session-state` |
| Antigravity | `~/.gemini/antigravity*` |
| Goose | `~/.local/share/goose/sessions` |
| Kiro | `~/.kiro/sessions` |
| OpenCode | `~/.local/share/opencode` |
| Hermes | `~/.hermes` |
| Cline, Roo Code | their folders inside the editor's `globalStorage` * |
| Gemini CLI | `~/.gemini/tmp` |
| Grok | `~/.grok/sessions`, `~/.grok/agent-host` |
| OpenClaw | `~/.openclaw/agents` |
| Kilo Code | `~/.local/share/kilo`, and its folder inside the editor's `globalStorage` * |
| Qwen Code | `~/.qwen` |
| Kimi Code | `~/.kimi-code/sessions` |
| Droid | `~/.factory/sessions` |
| Amp | `~/.local/share/amp/threads` |
| Crush | the `crush.db` of each project in its list |
| Continue | `~/.continue/sessions` |

\* In `~/Library/Application Support` on macOS, `%APPDATA%` on Windows and `~/.config` on Linux.

</details>

It counts every call to an MCP server, except calls you refused and calls to servers an app runs for itself. It also counts the MCP features you used: apps, skills, events, tasks, elicitation, resources, prompts, file uploads, folders of resources and server cards.

## Limitations

**It only sees what is on this computer.** These are not included:

- Chats on claude.ai and chatgpt.com, and in the Claude and ChatGPT apps
- Agents that run in the cloud, such as Claude Code on the web, Codex cloud and Cursor's cloud agents
- Windsurf and Raycast, which encrypt their history, and Zed, which doesn't save which server a call went to

**Claude Code deletes its history after 30 days by default.** The page says which dates it covers, and how many conversations are gone when it can tell. Where it can, it also gives a rough estimate of the missing calls, which can be off by half or double. The estimate isn't added to your numbers. What it has read once still counts later, so run it every month to get a whole year, or keep the history longer in `~/.claude/settings.json`:

```json
{ "cleanupPeriodDays": 400 }
```

**Some apps save less than others.**

- Cursor and Grok don't save the time of every call, and Continue saves none. Those calls count on the day of their chat, or the day it last changed, and are left out of the hours.
- Grok, Hermes, Cline, Roo Code and Kilo Code's editor extension don't say which calls failed.
- MCP features and apps are counted only where an app records them, so you may have used more than the page says.

**Some numbers are worked out.** Whether a call read or changed something comes from the tool's own read-only mark, then from its input and name. A server you use under two names can count as two.

**Not every MCP App can be opened again.** It takes the app's page and the input and result of the call, which only Claude Code, Claude Cowork, Codex, Goose and Kiro keep. The page has up to 12 apps, with 120 calls of each.

**Support for Gemini CLI, OpenClaw, Kilo Code, Qwen Code, Kimi Code, Droid, Amp, Crush and Continue is new** and may miss calls. If a number looks wrong, [open an issue](https://github.com/idosal/mcp-wrapped/issues).

**Older versions of Node.js need some help.** Cursor, Goose, OpenCode, Hermes, Kilo Code, Crush and OpenClaw keep databases, which take Node.js 22.13 or the `sqlite3` command. Older Codex sessions take Node.js 22.15 or the `zstd` command. Without them, that history is skipped.

## Privacy

Everything is read and counted on your computer. This is what uses the network, and what doesn't:

| When you | What happens |
| --- | --- |
| Run `npx @idosal/mcp-wrapped` | Nothing is sent. Once `npx` has downloaded it, it works with the network off. |
| Add `--ask-github` | It asks GitHub about your own work in MCP's public repositories, through `gh`. It never sees your token. |
| Add `--ask-servers` or `--server` | It asks MCP servers for the pages of their apps, with the scripts and styles those pages load. It sends them nothing else and never uses your keys. To ask a server that runs as a command, it starts it and stops it afterwards. It skips servers that only a project's settings list. |
| Use the plugin | It does both of the above. It also adds a short summary to the chat, so that app's AI can read it like anything else there: your totals and dates, and the names of your top servers, agents, apps and contributions. If no AI should see any of it, use the command. |
| Open your page | It asks mcpwrapped.dev whether there's anything to compare with yet. It sends nothing of yours, and can't connect anywhere else. The exception is an old app whose code is still on its own website: it loads from there when you click it. |
| Save | The picture and the video are drawn on your device. Nothing is sent. |
| Compare | The public numbers come to you. Yours aren't uploaded. |
| Share | You see the shared version first. It's uploaded only when you press **Publish**. |

**It keeps no prompts.** So the next run is quick, it saves the servers, tools, times, sessions and folders of your calls in `~/.mcp-wrapped`, with the app pages it got. Delete that folder to start over. It also looks at the apps' own logs and counts, at the git history of your copies of MCP's repositories, and at the settings files that list your MCP servers. Those can hold keys, and it keeps none of them.

**Your own page can hold private data.** The MCP Apps in it have the input and result of your calls. Look through it before you send the file to anyone, or make it with `--no-apps`. Each app in it runs in a sandbox.

**A shared page holds much less.** It has:

- counts, dates and hours
- which agents and MCP features you used
- the names of servers on a [public list](plugin/scripts/catalog.mjs). Any other is a "Private server".
- that you contributed to MCP, if you did, but not where, how much or in what role

Anyone with the link can open it. Search engines are asked to skip it. It's deleted after a year, or when you press **Delete** in the browser you published it from. Sites where you posted the link may keep its preview picture. It counts in the public totals, which start once enough people have shared a page for that year, 5 for now. They're rounded, and name only what at least 5 pages have.

**The video** is a vertical MP4. It has what a shared page has, and also how many calls each agent made, your longest session, and how your top servers changed over the year. It needs a recent Chrome, Edge or Safari.

## Compare

**Compare** on the last slide shows where your calls, servers, tools and active days sit among all the pages people have shared. The button shows up once enough people have shared one for that year. To compare with one person, press **Compare with me** on their page. You don't have to share yours for either, and your numbers aren't uploaded. If both pages are online, the comparison gets a link of its own.

With the plugin you can also ask your agent. It can get your numbers and the public ones, and compare them.

## Run your own website

The website is one Cloudflare Worker with a KV namespace.

```
npm install
npm run deploy
```

Then point the script at it with `MCP_WRAPPED_SITE=https://your-site.example`. Set it to `none` to leave sharing out of the page.

Drawing a preview picture takes more CPU time than Workers Free allows per request, so links from a free account may have no picture.

## Work on it

```
npm run dev     # the website, on your computer
npm run build   # rebuild plugin/assets and plugin/scripts/server.mjs after a change in page/
npm run deploy:live   # put the website at mcpwrapped.dev up to date
npm run maintainers   # read MCP's list of maintainers again, before a release
npm test
```

MIT license. The font is [Mona Sans](https://github.com/github/mona-sans), under the SIL Open Font License. The app icons on the website belong to their owners.

MCP Wrapped is a community project. It isn't affiliated with the Model Context Protocol project.
