---
title: Use your libraries in other AI apps
description: What connecting through MCP does, what it's good for, and what it can't do yet.
nav: Overview
group: mcp
order: 1
feature: mcp
---

Your AI coding assistant is good at code, but it doesn't know your product specs, your team's design notes, or the current version of a framework's docs. Askfolio can hand it that context: connect it once, and it can search your libraries whenever it needs to.

The connection uses **MCP** (Model Context Protocol), an open standard that lets AI apps discover and call outside tools. Askfolio offers a small set of read-only tools; your assistant decides when to call them.

## What your assistant can do

- **Search** a library by meaning, not just exact words. Asking about "refund states" finds a section titled "after-sales order lifecycle".
- **Browse** like a person: list the documents, open one's outline, read a whole section.
- **Explore the concept map** of a library, if you've generated one.

Every passage comes back with its file name and section, so your assistant can tell you where an answer came from.

## Good for

**While coding**

- Check the spec before writing a feature: *"Look up the coupon stacking rules in my Askfolio specs, then implement them."*
- Turn acceptance criteria into tests.
- Review a change against the requirements and list branches it misses.

**Working with an older project**

- Learn how a system was meant to work before reading its code.
- Find the reasoning behind a design: decision records and post-mortems that the code doesn't explain.
- Find where the docs and the code disagree. Askfolio tells your assistant that documents record intent and may be out of date, so when they conflict with the code, it should trust the code and point out the conflict.

**Up-to-date framework docs**

- Add the pages of a framework's documentation to a library. Your assistant then checks the version you actually use instead of relying on what it remembers.

**Writing**

- Draft a new spec that reuses the definitions and terms of the existing ones.
- Check a requirement change against existing rules.

## Why search instead of answers

Askfolio gives your assistant passages and sources, not finished answers. Your assistant already has a capable model; handing it the original text lets it reason over the full context. It also means searches **don't use your daily free answers**.

## Limits for now

- **Read-only.** Your assistant can't add, change or delete anything.
- **Your own libraries only.** Public libraries and libraries shared with you aren't searchable yet.
- **Text only.** Diagrams and screenshots inside PDFs aren't read. If a key flow lives in a diagram, write it out in text before uploading.
- **Comes with the Askfolio app.** Connecting AI tools is part of the Askfolio iPhone app: sign in to the app once with your account, and **Settings → Connect** opens on the web too.
- **Coding assistants first.** Claude Code, Cursor, VS Code and other apps that let you add a server with a header work today. Claude and ChatGPT's own apps need a sign-in flow that's still being built.

Next: [set it up](/docs/mcp-setup).
