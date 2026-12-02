---
title: 连接 Claude Code、Cursor 或 VS Code
description: 在设置里点一个按钮就能把 Askfolio 加进你的助手，也可以手动配置。
nav: 配置
group: mcp
order: 2
feature: mcp
---

## 1. 最快的办法：点一个按钮

1. 打开**设置 → 连接**。（如果提示先装 App：连接 AI 工具随 Askfolio iPhone App 提供，用这个账号在 App 里登录一次再回来。）
2. 在你用的工具那张卡片上点按钮：
   - **Claude Code → 复制命令**：把复制好的命令粘贴到终端里运行。
   - **Cursor → 加到 Cursor**、**VS Code → 加到 VS Code**：会打开对应的软件，它问要不要添加 Askfolio 时点同意。
3. 就这样。系统会自动生成一个以工具命名的个人访问令牌（以 `afp_` 开头），**只显示这一次**，同时给出同一份配置的文字版，万一软件没打开可以照着加。

下面几节解释这份配置做了什么，想手动加、或者用别的 MCP 应用时看。

你的 Askfolio 服务地址是：

```text
{{MCP_URL}}
```

## 2. 把 Askfolio 加进助手

### Claude Code

在终端运行下面这条命令，把 `afp_…` 换成你的令牌：

```bash
claude mcp add --transport http askfolio {{MCP_URL}} --header "Authorization: Bearer afp_…"
```

这样只加到当前项目。想在所有项目里都能用，在 `add` 后面加上 `--scope user`。

检查是否成功：打开 Claude Code，输入 `/mcp`，应该能看到 **askfolio** 显示为已连接。

### Cursor

把下面的内容加进 `~/.cursor/mcp.json`（所有项目）或某个项目里的 `.cursor/mcp.json`：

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

然后打开 **Cursor Settings → MCP**，确认 askfolio 列出了它的工具。

### VS Code

VS Code 的智能体模式读取项目里的 `.vscode/mcp.json`：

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

### 其他应用

只要能通过 **Streamable HTTP** 连接远程服务器、并且能加自定义请求头的 MCP 应用都可以。地址用上面那个，请求头填 `Authorization: Bearer afp_…`。

## 3. 试一下

问助手一个你的文档里有答案的问题，并提到 Askfolio，让它知道去哪里查：

> 在我的 Askfolio 知识库里查一下退款流程是怎样的，回答时注明文件名。

更多例子见[提问示例](/docs/mcp-prompts)。

## 保管好令牌

拿到令牌的人就能读你的知识库。不要把含有令牌的配置文件提交进代码仓库：放在用户级的配置里，或者把项目里的那个文件加进 `.gitignore`。令牌泄露了，就到**设置 → 连接**里撤销，它会立刻失效。
