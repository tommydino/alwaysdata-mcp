#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

const API_BASE = "https://api.alwaysdata.com/v1";
const token = process.env.ALWAYSDATA_API_TOKEN;
const account = process.env.ALWAYSDATA_ACCOUNT;

function requiredConfig() {
  if (!token) throw new Error("Set ALWAYSDATA_API_TOKEN in the MCP server environment.");
}

async function api(path: string, init: RequestInit = {}) {
  requiredConfig();
  const user = `${token}${account ? ` account=${account}` : ""}:`;
  const auth = Buffer.from(user).toString("base64");
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { Authorization: `Basic ${auth}`, Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
    signal: AbortSignal.timeout(30_000),
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`Alwaysdata API returned HTTP ${response.status}.`);
  return body ? JSON.parse(body) as unknown : { success: true };
}

// Site records can contain passwords and tokens in environment and command fields.
const publicSiteFields = ["id", "href", "name", "type", "path", "working_directory", "addresses", "annotation", "is_disabled", "ssl_force", "nodejs_version", "python_version", "php_version", "success"] as const;
function safeSite(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(safeSite);
  if (!value || typeof value !== "object") return value;
  const site = value as Record<string, unknown>;
  return Object.fromEntries(publicSiteFields.filter((key) => key in site).map((key) => [key, site[key]]));
}

function validRepositoryUrl(value: string): boolean {
  if (/^git@[\w.-]+:[\w./-]+$/.test(value)) return true;
  try {
    const url = new URL(value);
    return ["https:", "ssh:"].includes(url.protocol) && !!url.hostname && !url.password && (url.protocol !== "https:" || !url.username);
  } catch { return false; }
}

const server = new Server({ name: "alwaysdata-mcp", version: "0.1.0" }, { capabilities: { tools: {} } });

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    { name: "alwaysdata_list_sites", description: "List websites in the configured Alwaysdata account.", inputSchema: { type: "object", properties: {} } },
    { name: "alwaysdata_get_site", description: "Get configuration for an Alwaysdata website by numeric site ID.", inputSchema: { type: "object", properties: { site_id: { type: "integer", minimum: 1 } }, required: ["site_id"] } },
    { name: "alwaysdata_restart_site", description: "Restart an Alwaysdata website by numeric site ID.", inputSchema: { type: "object", properties: { site_id: { type: "integer", minimum: 1 } }, required: ["site_id"] } },
    { name: "alwaysdata_deploy_git", description: "Deploy a Git repository to an Alwaysdata directory over SSH, then optionally restart a site. The SSH key must already be installed in Alwaysdata and the destination must be a dedicated application directory.", inputSchema: { type: "object", properties: { repository_url: { type: "string", description: "HTTPS or SSH Git clone URL" }, branch: { type: "string", default: "main" }, remote_path: { type: "string", description: "Absolute destination path on Alwaysdata, e.g. /home/account/www/app" }, ssh_host: { type: "string", description: "Optional, defaults to ALWAYSDATA_SSH_HOST" }, ssh_user: { type: "string", description: "Optional, defaults to ALWAYSDATA_SSH_USER" }, site_id: { type: "integer", minimum: 1, description: "Optional Alwaysdata site ID to restart after deployment" } }, required: ["repository_url", "remote_path"] } },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  try {
    const args = request.params.arguments ?? {};
    let result: unknown;
    if (request.params.name === "alwaysdata_list_sites") {
      result = safeSite(await api("/site/"));
    } else if (request.params.name === "alwaysdata_get_site") {
      const input = z.object({ site_id: z.number().int().positive() }).parse(args);
      result = safeSite(await api(`/site/${input.site_id}/`));
    } else if (request.params.name === "alwaysdata_restart_site") {
      const input = z.object({ site_id: z.number().int().positive() }).parse(args);
      result = safeSite(await api(`/site/${input.site_id}/restart/`, { method: "POST" }));
    } else if (request.params.name === "alwaysdata_deploy_git") {
      const input = z.object({
        repository_url: z.string().refine(validRepositoryUrl, "Use an HTTPS or SSH Git URL without embedded credentials"),
        branch: z.string().regex(/^[A-Za-z0-9][\w./-]*$/).refine((v) => !v.includes("..") && !v.endsWith("/") && !v.endsWith(".lock"), "Invalid Git branch name").default("main"),
        remote_path: z.string().regex(/^\/home\/[\w.-]+\/[\w./-]+$/).refine((v) => !v.split("/").includes(".."), "Path traversal is not allowed"),
        ssh_host: z.string().optional(), ssh_user: z.string().optional(), site_id: z.number().int().positive().optional(),
      }).parse(args);
      const host = input.ssh_host ?? process.env.ALWAYSDATA_SSH_HOST;
      const user = input.ssh_user ?? process.env.ALWAYSDATA_SSH_USER ?? account;
      if (!host || !user) throw new Error("Set ALWAYSDATA_SSH_HOST and ALWAYSDATA_SSH_USER, or pass them to the tool.");
      if (!/^[\w.-]+$/.test(host) || !/^[\w.-]+$/.test(user)) throw new Error("SSH host or username contains unsupported characters.");
      const target = `${user}@${host}`;
      const q = (s: string) => `'${s.replaceAll("'", "'\\''")}'`;
      // Repository URL and branch are shell-quoted; known_hosts and SSH agent/keys stay user-managed.
      const path = q(input.remote_path);
      const repo = q(input.repository_url);
      const branch = q(input.branch);
      const cmd = `set -eu; if [ -L ${path} ]; then echo 'Refusing symlink destination' >&2; exit 1; fi; if [ -e ${path} ]; then if [ ! -d ${path} ]; then echo 'Destination is not a directory' >&2; exit 1; fi; root=$(git -C ${path} rev-parse --show-toplevel 2>/dev/null) || { echo 'Destination is not a Git checkout' >&2; exit 1; }; actual=$(cd ${path} && pwd -P); root=$(cd "$root" && pwd -P); if [ "$actual" != "$root" ]; then echo 'Destination is inside another Git checkout' >&2; exit 1; fi; origin=$(git -C ${path} remote get-url origin); if [ "$origin" != ${repo} ]; then echo 'Existing checkout has a different origin URL' >&2; exit 1; fi; git -C ${path} fetch origin ${branch}; git -C ${path} checkout ${branch}; git -C ${path} merge --ff-only FETCH_HEAD; else git clone --branch ${branch} --single-branch ${repo} ${path}; fi`;
      const { execFile } = await import("node:child_process");
      const { promisify } = await import("node:util");
      const run = promisify(execFile);
      const deployed = await run("ssh", ["-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes", "--", target, cmd], { timeout: 120_000, maxBuffer: 2 * 1024 * 1024 });
      let restarted: unknown;
      if (input.site_id) restarted = safeSite(await api(`/site/${input.site_id}/restart/`, { method: "POST" }));
      result = { deployed: true, repository_url: input.repository_url, branch: input.branch, remote_path: input.remote_path, output: deployed.stdout.trim(), ...(restarted ? { restart: restarted } : {}) };
    } else {
      throw new Error(`Unknown tool: ${request.params.name}`);
    }
    return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
  } catch (error) {
    return { isError: true, content: [{ type: "text", text: error instanceof Error ? error.message : String(error) }] };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
