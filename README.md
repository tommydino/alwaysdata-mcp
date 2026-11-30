# Alwaysdata MCP

A local MCP server for inspecting Alwaysdata sites, restarting a site, and deploying a GitHub branch to an Alwaysdata account over SSH.

## Requirements

- Node.js 20 or newer
- An Alwaysdata API token
- SSH access to your Alwaysdata account, with the public key installed in Alwaysdata
- Git installed on the Alwaysdata server

The Alwaysdata REST API does not transfer a project checkout. This server therefore uses SSH to run `git clone` or a fast-forward-only `git pull` in the destination directory, and uses the API for site listing, inspection, and restart.

## Configure

Copy `.env.local.example` to `.env` and set:

```env
ALWAYSDATA_API_TOKEN=your_token
ALWAYSDATA_ACCOUNT=your_account
ALWAYSDATA_SSH_HOST=ssh-your_account.alwaysdata.net
ALWAYSDATA_SSH_USER=your_account
```

Keep `.env` private; it is excluded by `.gitignore`. The API token has the permissions of your Alwaysdata profile. Create a token just for this integration and do not paste it into chat or commit it.
Set the local file permissions with `chmod 600 .env` so other users on the computer cannot read it.

Install and build:

```sh
npm install
npm run build
```

## Configure Codex

The repo includes `.codex/config.toml` as a template. Codex still needs a local MCP entry to start the server; project files cannot start a local process on their own. Add the following to `~/.codex/config.toml`, replacing the path with the absolute path to this checkout:

```toml
[mcp_servers.alwaysdata]
command = "sh"
args = ["/absolute/path/to/alwaysdata-mcp/run-mcp.sh"]
```

The launcher loads `.env` from this repo and starts the built server. Restart Codex after changing MCP configuration.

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

The destination should be a directory dedicated to the deployed application. The deploy tool never force-pushes, resets, or deletes files. Existing Git checkouts are fetched and updated with a fast-forward-only merge; if the remote and local histories diverge, deployment stops and reports the error. SSH host key verification is strict, and SSH keys/host entries are managed by the user.
For an existing checkout, its Git root must be the destination directory and its `origin` URL must exactly match `repository_url`. Standard GitHub SSH URLs such as `git@github.com:OWNER/PROJECT.git` are supported.

For private GitHub repositories, configure GitHub SSH access on the Alwaysdata account (or another non-interactive Git credential mechanism) before deploying.

## Security notes

- The launcher reads credentials from the local `.env` file into the process environment. Keep that file private and untracked.
- Site inspection returns only selected non-secret fields. Alwaysdata environment variables and startup commands are omitted.
- SSH commands use fixed arguments, validate destination paths and shell-quote repository inputs.
- SSH runs with batch mode and strict host-key checking, so it will not prompt for passwords or trust unknown hosts.
- Deploying runs Git commands on the selected Alwaysdata account and changes the selected destination directory.
