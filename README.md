# cw

Log time to Jira from the terminal. Entries are standard Jira worklogs, so they show up in Clockwork.

## Requirements

- macOS
- Node.js 24.2 or later
- [Atlassian CLI](https://developer.atlassian.com/cloud/acli/) (`brew install acli`)

## Setup

```bash
git clone https://github.com/raj-codal/CW-CLI.git
cd CW-CLI
npm link
acli jira auth login --web
```

`npm link` puts `cw` on your PATH. The login opens your browser once; after that the session renews itself. If it ever lapses, `cw` opens the browser login for you.

## Usage

```bash
cw log <ISSUE-KEY> <duration> [comment] [--date YYYY-MM-DD] [--at HH:MM]
cw list <ISSUE-KEY>
```

```bash
cw log PROJ-123 1h "Code review"                          # now
cw log PROJ-123 1h30m "Standup" --date 2026-12-07         # that day at 09:00
cw log PROJ-123 45m "Sync" --date 2026-12-07 --at 14:30   # that day at 14:30
cw list PROJ-123                                          # worklogs on the issue
```

- **Duration** uses Jira's format: `2h`, `45m`, `1h30m`, `1.5h`.
- **`--date`** without `--at` logs at 09:00 local time. **`--at`** without `--date` logs today. With neither, the entry starts now.
- **`--at`** is 24-hour `HH:MM` in your local timezone.

## How auth works

`cw` has no token of its own. It reads the OAuth session that `acli` keeps in the macOS keychain and calls the Jira REST API with it, because `acli` has no worklog command. It logs to whichever Jira site `acli` is logged in to.

The keychain entry is `acli`'s private format, so an `acli` upgrade could break this. If `cw` suddenly reports "Not logged in" while `acli jira auth status` says you are, that is the likely cause.

## Tests

```bash
npm test
```
