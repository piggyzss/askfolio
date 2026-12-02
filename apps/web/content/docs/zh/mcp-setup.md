---
title: 连接 Claude Code、Cursor 或 VS Code
description: 生成一个个人访问令牌，大约一分钟把 Askfolio 加进你的助手。
nav: 配置
group: mcp
order: 2
feature: mcp
---

## 1. 生成令牌

1. 打开**设置 → 连接**。（如果提示先装 App：连接 AI 工具随 Askfolio iPhone App 提供，用这个账号在 App 里登录一次再回来。）
2. 给令牌起一个以后认得出的名字，比如「笔记本上的 Claude Code」，点**生成令牌**。
3. 复制令牌。它以 `afp_` 开头，**只显示这一次**。

页面上还会给出填好令牌的命令和配置，可以直接复制。下面解释它们分别做什么。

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
