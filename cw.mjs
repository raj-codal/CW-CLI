#!/usr/bin/env node
// Logs time as Jira worklogs, which Clockwork reads. acli has no worklog command, so this calls the Jira REST API with acli's OAuth session.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { parseArgs } from 'node:util';
import { gunzipSync } from 'node:zlib';

const USAGE = `Usage:
  cw log <ISSUE-KEY> <duration> [comment] [--date YYYY-MM-DD] [--at HH:MM]
  cw list <ISSUE-KEY>

  duration: Jira format, e.g. 2h, 45m, 1h30m, 1.5h

Auth: uses the Atlassian CLI's browser login (acli jira auth login --web); opens it for you when needed.`;

// "1h30m" -> "1h 30m"; null if not a Jira duration
export function parseDuration(s) {
  const parts = s.replace(/\s+/g, '').match(/\d+(\.\d+)?[wdhm]/g);
  return parts && parts.join('') === s.replace(/\s+/g, '') ? parts.join(' ') : null;
}

// Jira wants "2026-12-14T09:00:00.000+0530"; a bare date is logged at 09:00 local time, a bare time today.
export function jiraStarted(date, time) {
  const p = (n) => String(Math.abs(n)).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  if ((date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) || (time && !/^\d{2}:\d{2}$/.test(time))) return null;
  const d = date || time ? new Date(`${date ?? ymd(new Date())}T${time ?? '09:00'}:00`) : new Date();
  if (isNaN(d)) return null;
  const off = -d.getTimezoneOffset();
  return `${ymd(d)}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.000${off < 0 ? '-' : '+'}${p(Math.trunc(off / 60))}${p(off % 60)}`;
}

function die(msg) {
  console.error(msg);
  process.exit(1);
}

// "<cloud_id>:<account_id>" of acli's active Jira login, or null
const profile = () => {
  try {
    return readFileSync(`${homedir()}/.config/acli/jira_config.yaml`, 'utf8').match(/^current_profile:\s*"?([\w-]+:[\w-]+)"?\s*$/m)?.[1] ?? null;
  } catch {
    return null;
  }
};

// shortcut: reads acli's own keychain entry (go-keyring base64 + gzip JSON), which is not a public format;
// if an acli upgrade breaks this, register our own OAuth app instead.
function storedToken(p) {
  try {
    const raw = execFileSync('security', ['find-generic-password', '-s', 'acli', '-a', `jira:${p}`, '-w'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return JSON.parse(gunzipSync(Buffer.from(raw.trim().replace(/^go-keyring-base64:/, ''), 'base64')));
  } catch {
    return null;
  }
}

// Returns { cloudId, token } from acli's OAuth session, renewing or opening the browser login when needed.
function session() {
  const fresh = () => {
    const p = profile();
    const t = p && storedToken(p);
    return t && new Date(t.expiry) - Date.now() > 60_000 ? { cloudId: p.split(':')[0], token: t.access_token } : null;
  };
  const acli = (...args) => spawnSync('acli', ['jira', 'auth', ...args], { stdio: args[0] === 'login' ? 'inherit' : 'ignore' });
  let s = fresh();
  if (!s) acli('status'); // acli renews an expired token itself
  s ??= fresh();
  if (!s && acli('login', '--web').error) die('acli not found. Install it: brew install acli');
  return s ?? fresh() ?? die('Not logged in. Run: acli jira auth login --web');
}

async function jira(path, init = {}) {
  const { cloudId, token } = session();
  const res = await fetch(`https://api.atlassian.com/ex/jira/${cloudId}/rest/api/2${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  const body = await res.text();
  if (!res.ok) die(`Jira ${res.status}: ${body}`);
  return JSON.parse(body);
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { date: { type: 'string' }, at: { type: 'string' }, help: { type: 'boolean', short: 'h' } },
  });
  const [cmd, key, dur, ...comment] = positionals;
  if (values.help || !cmd) die(USAGE);
  if (!/^[A-Z][A-Z0-9_]*-\d+$/i.test(key ?? '')) die(`Bad issue key: ${key}\n\n${USAGE}`);

  if (cmd === 'log') {
    const timeSpent = parseDuration(dur ?? '');
    const started = jiraStarted(values.date, values.at);
    if (!timeSpent) die(`Bad duration: ${dur}`);
    if (!started) die(`Bad date or time: ${values.date ?? ''} ${values.at ?? ''}`);
    const w = await jira(`/issue/${key}/worklog`, {
      method: 'POST',
      body: JSON.stringify({ timeSpent, started, comment: comment.join(' ') }),
    });
    console.log(`Logged ${w.timeSpent} on ${key.toUpperCase()} at ${w.started} (worklog ${w.id})`);
  } else if (cmd === 'list') {
    // shortcut: first page only (Jira returns up to 5000 worklogs per issue), paginate if an issue ever exceeds that
    const { worklogs } = await jira(`/issue/${key}/worklog`);
    for (const w of worklogs) console.log(`${w.started.slice(0, 10)}  ${w.timeSpent.padEnd(8)} ${w.author.displayName}  ${w.comment ?? ''}`);
  } else die(USAGE);
}
