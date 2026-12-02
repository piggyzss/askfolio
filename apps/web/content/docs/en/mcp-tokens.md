---
title: Tokens and troubleshooting
description: How personal access tokens work, and what to do when the connection doesn't.
nav: Troubleshooting
group: mcp
order: 5
feature: mcp
---

## About tokens

- A token lets an app **read** your libraries as you. It can't change anything or see your account settings.
- It's shown **once**, when you create it. Askfolio only keeps a fingerprint (a hash), so a lost token can't be recovered: create a new one.
- You can have up to **10** tokens. Use one per app or device, so you can revoke one without breaking the others.
- **Revoke** a token in **Settings → Connect**. It stops working immediately; your libraries aren't affected.
- The list shows when each token was **last used** (to within a few minutes), which helps you spot one you no longer need.
- Deleting your account deletes all its tokens.

## Troubleshooting

**The app says it can't connect, or returns 401**

The token is missing, mistyped or revoked. Check the header is exactly `Authorization: Bearer afp_…` with one space after `Bearer`. If in doubt, create a new token.

**It returns 403, "app_required"**

The token belongs to an account that hasn't signed in to the Askfolio iPhone app. Sign in to the app once with that account; the same token then works.

**It connects but says there are no knowledge bases**

You don't have a library yet, or you created the token on a different account (for example on a local copy instead of the live site). The token only sees libraries of the account that created it.

**A document is missing from `list_documents`**

Only documents that finished processing are listed. Check the document's status in the library; if it failed, upload it again.

**Search doesn't find something you know is there**

- Ask your assistant to search using the words the document would use.
- Ask it to open the document's outline and read the section, instead of searching.
- If the content is in a diagram or a screenshot, it wasn't read. Write it out as text and upload it again.

**The concept map tools return nothing**

The library doesn't have a concept map yet. Search and reading still work.

**Your assistant answers from memory instead of your library**

Mention Askfolio and the library name in your request, or tell it to search before answering. See [example prompts](/docs/mcp-prompts).
