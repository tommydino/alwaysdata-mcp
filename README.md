# Alwaysdata MCP

A local MCP server that lets Codex list and inspect Alwaysdata sites, restart a site, and deploy a Git branch over SSH. **Cloning this repository does not register the tools in Codex.** Follow the local setup below.

## 1. Install

You need Node.js 20+ and an Alwaysdata API token. Deployment also needs Git and SSH access to your Alwaysdata account.

```sh
git clone https://github.com/tommydino/alwaysdata-mcp.git
cd alwaysdata-mcp
npm ci
npm run build
cp .env.local.example .env
chmod 600 .env
```

Edit `.env` with your own values:

```env
ALWAYSDATA_API_TOKEN=your_api_token
ALWAYSDATA_ACCOUNT=your_account
ALWAYSDATA_SSH_HOST=ssh-your_account.alwaysdata.net
ALWAYSDATA_SSH_USER=your_account
```

Create the token in your Alwaysdata profile. Keep `.env` private and never commit it or paste its contents into chat.

## 2. Make the tools visible in Codex Desktop

In Codex Desktop, the local MCP process is launched from your user configuration. Open `~/.codex/config.toml` on the same computer as the Desktop app and add this entry, replacing the example path with the absolute path to your checkout:

```toml
[mcp_servers.alwaysdata]
command = "sh"
args = ["/absolute/path/to/alwaysdata-mcp/run-mcp.sh"]
```

The `.codex/config.toml` in this repository is only a template and does not register the server for your Desktop app. The launcher reads `.env` from this checkout and runs `dist/index.js`. Fully quit and reopen Codex Desktop after adding the server or rebuilding it, then open a new local chat.

To check discovery in the Desktop chat, ask: **“List my Alwaysdata sites using `alwaysdata_list_sites`.”** It should return site IDs and addresses. If Codex cannot find the tool, check the absolute path, `.env`, and `dist/index.js`. You can optionally run `codex mcp list` in a terminal to confirm the server is registered. Running `sh /absolute/path/to/alwaysdata-mcp/run-mcp.sh` shows startup errors; on success it waits silently for MCP input. Stop it with Ctrl+C.

## Tools and examples

| Tool | Purpose |
| --- | --- |
| `alwaysdata_list_sites` | List sites in the configured account. |
| `alwaysdata_get_site` | Inspect one site by numeric `site_id`. |
| `alwaysdata_restart_site` | Restart one site by numeric `site_id`. |
| `alwaysdata_deploy_git` | Clone or update a Git branch, optionally restarting a site. |

Example requests to Codex:

- “List my Alwaysdata sites.”
- “Show Alwaysdata site 1234.”
- “Restart Alwaysdata site 1234.”
- “Deploy `main` from `git@github.com:OWNER/PROJECT.git` to `/home/ACCOUNT/www/project` and restart site 1234.”

## Deploy

Example tool arguments:

```json
{
  "repository_url": "git@github.com:OWNER/PROJECT.git",
  "branch": "main",
  "remote_path": "/home/ACCOUNT/www/project",
  "site_id": 1234
}
```

`branch` defaults to `main`; `site_id` is optional. HTTPS Git URLs work for public repositories. For private repositories, configure non-interactive GitHub access **on the Alwaysdata SSH account**, since clone and fetch run there. The Codex computer must be able to SSH to Alwaysdata without a password prompt, and the host key must already be trusted.

Use a dedicated destination under `/home/ACCOUNT/`. For an existing checkout, that directory must be the Git root and its `origin` URL must exactly match `repository_url`. Updates use a fast-forward-only merge. The tool does not install dependencies, build the app, migrate a database, or check site health; arrange those steps separately if needed.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Tools do not appear in Codex Desktop | Confirm the entry exists in `~/.codex/config.toml`, fully quit and reopen the app, and start a new local chat. |
| `.env` or `dist/index.js` is missing | Create `.env` in this checkout; run `npm ci && npm run build` here. |
| API returns HTTP 401/403 | Check the token and account name in `.env`, then restart Codex. |
| SSH fails | Check host, user, key, and known-host fingerprint from the Codex computer. |
| Deploy rejects a checkout | Confirm the destination is the Git root and `git remote get-url origin` exactly matches `repository_url`. |
| Private clone fails | Configure GitHub access on Alwaysdata, not only on your computer. |

## Security

The launcher loads the local `.env` file into the server process. Keep it untracked and readable only by your user (`chmod 600 .env`). Site inspection returns selected fields; Alwaysdata environment variables and startup commands are omitted. SSH uses batch mode and strict host-key checking. Deploy changes files in the selected destination and an optional restart affects the selected site.
