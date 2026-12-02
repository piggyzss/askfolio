---
title: Connect Claude Code, Cursor or VS Code
description: Create a personal access token and add Askfolio to your assistant in about a minute.
nav: Setup
group: mcp
order: 2
feature: mcp
---

## 1. Create a token

1. Open **Settings → Connect**. (If it asks you to get the app first: connecting comes with the Askfolio iPhone app. Sign in to the app once with this account, then come back.)
2. Give the token a name you'll recognize later, like *Claude Code on my laptop*, and choose **Create token**.
3. Copy the token. It starts with `afp_` and **is shown only once**.

The page also shows the exact command and config for your token, ready to copy. The steps below explain what they do.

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
