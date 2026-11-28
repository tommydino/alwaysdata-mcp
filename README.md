# Alwaysdata MCP

A local MCP server for inspecting Alwaysdata sites, restarting a site, and deploying a GitHub branch to an Alwaysdata account over SSH.

## Requirements

- Node.js 20 or newer
- An Alwaysdata API token
- SSH access to your Alwaysdata account, with the public key installed in Alwaysdata
- Git installed on the Alwaysdata server

The Alwaysdata REST API does not transfer a project checkout. This server therefore uses SSH to run `git clone` or a fast-forward-only `git pull` in the destination directory, and uses the API for site listing, inspection, and restart.

## Configure

Copy `.env.example` to `.env` and set:

```env
ALWAYSDATA_API_TOKEN=your_token
ALWAYSDATA_ACCOUNT=your_account
ALWAYSDATA_SSH_HOST=ssh-your_account.alwaysdata.net
ALWAYSDATA_SSH_USER=your_account
```

Keep `.env` private; it is excluded by `.gitignore`. The API token has the permissions of your Alwaysdata profile. Create a token just for this integration and do not paste it into chat or commit it.

Install and build:

```sh
npm install
npm run build
```

## Configure Codex

Add a server entry to your Codex MCP configuration. Use absolute paths and the path to this checkout:

```toml
[mcp_servers.alwaysdata]
command = "node"
args = ["/absolute/path/to/alwaysdata-mcp/dist/index.js"]

[mcp_servers.alwaysdata.env]
ALWAYSDATA_API_TOKEN = "your_token"
ALWAYSDATA_ACCOUNT = "your_account"
ALWAYSDATA_SSH_HOST = "ssh-your_account.alwaysdata.net"
ALWAYSDATA_SSH_USER = "your_account"
```

Alternatively run `npm run dev` from the checkout with the variables in the shell environment. Restart Codex after changing MCP configuration.

## Tools

- `alwaysdata_list_sites`: list sites for the configured account.
- `alwaysdata_get_site`: inspect a site by numeric ID.
- `alwaysdata_restart_site`: restart a site by numeric ID.
- `alwaysdata_deploy_git`: clone or fast-forward-pull a GitHub repository branch to a dedicated directory, then optionally restart a site.

Example deploy arguments:

```json
{
  "repository_url": "https://github.com/OWNER/PROJECT.git",
  "branch": "main",
  "remote_path": "/home/ACCOUNT/www/project",
  "site_id": 1234
}
```

The destination should be a directory dedicated to the deployed application. The deploy tool never force-pushes, resets, or deletes files. Existing Git checkouts are updated with `git pull --ff-only`; if the remote and local histories diverge, deployment stops and reports the error. SSH host key verification is strict, and SSH keys/host entries are managed by the user.

For private GitHub repositories, configure GitHub SSH access on the Alwaysdata account (or another non-interactive Git credential mechanism) before deploying.

## Security notes

- Credentials come only from the process environment; no secret is read from a repository file.
- SSH commands use fixed arguments, validate destination paths and shell-quote repository inputs.
- SSH runs with batch mode and strict host-key checking, so it will not prompt for passwords or trust unknown hosts.
- Deploying runs Git commands on the selected Alwaysdata account and changes the selected destination directory.
