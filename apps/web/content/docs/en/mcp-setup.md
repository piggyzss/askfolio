---
title: Connect Claude Code, Cursor or VS Code
description: One button in Settings adds Askfolio to your assistant. Manual setup is here too.
nav: Setup
group: mcp
order: 2
feature: mcp
---

## 1. The quick way: one button

1. Open **Settings → Connect**. (If it asks you to get the app first: connecting comes with the Askfolio iPhone app. Sign in to the app once with this account, then come back.)
2. Press the button on your tool's card:
   - **Claude Code → Copy command.** Paste the copied command into your terminal and run it.
   - **Cursor → Add to Cursor**, **VS Code → Add to VS Code.** The app opens and asks whether to add Askfolio; approve it.
3. That's it. A personal access token (starts with `afp_`) is created for you, named after the tool; it **is shown only once**, together with the same setup as text in case the app didn't open.

The sections below explain what that setup does, if you'd rather add it by hand or use another MCP app.

Your Askfolio server address is:

```text
{{MCP_URL}}
```

## 2. Add Askfolio to your assistant

### Claude Code

Run this in a terminal, with your token in place of `afp_…`:

```bash
claude mcp add --transport http askfolio {{MCP_URL}} --header "Authorization: Bearer afp_…"
```

This adds Askfolio to the current project. To use it in every project, add `--scope user` after `add`.

Check it worked: start Claude Code and type `/mcp`. You should see **askfolio** listed as connected.

### Cursor

Add this to `~/.cursor/mcp.json` (all projects) or `.cursor/mcp.json` in one project:

```json
{
  "mcpServers": {
    "askfolio": {
      "url": "{{MCP_URL}}",
      "headers": { "Authorization": "Bearer afp_…" }
    }
  }
}
```

Then open **Cursor Settings → MCP** and check that askfolio shows its tools.

### VS Code

In agent mode, VS Code reads `.vscode/mcp.json` in your project:

```json
{
  "servers": {
    "askfolio": {
      "type": "http",
      "url": "{{MCP_URL}}",
      "headers": { "Authorization": "Bearer afp_…" }
    }
  }
}
```

### Other apps

Any MCP app that can connect to a remote server over **Streamable HTTP** and send a custom header will work. Use the address above and the header `Authorization: Bearer afp_…`.

## 3. Try it

Ask your assistant something your documents cover, and mention Askfolio so it knows where to look:

> Search my Askfolio library for how refunds work, and quote the file name.

More ideas in [example prompts](/docs/mcp-prompts).

## Keep your token private

Anyone with your token can read your libraries. Don't commit a config file that contains it: put it in your user-level config, or add the project file to `.gitignore`. If a token leaks, revoke it in **Settings → Connect**; it stops working right away.
