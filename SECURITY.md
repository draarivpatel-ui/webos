# Security policy

## Reporting a vulnerability

Use the private GitHub Security Advisory form at [Report a vulnerability](https://github.com/draarivpatel-ui/webos/security/advisories/new). Do not open a public issue, pull request or discussion with exploit details.

Never include a live secret, token, cookie, private key, victim hostname or proprietary payload in a report. Use synthetic values and redacted transcripts.

## Supported versions

| Version | Status |
| --- | --- |
| latest `main` | Supported |

Security fixes are applied to the latest state of the default branch.

## Scope

This policy covers the static AarivOS browser desktop, including the window manager, localStorage virtual file system, terminal, editor, notes, files, paint, music, system monitor, settings and browser rendering.

In scope:

- A cross-site scripting or HTML injection path through file names, file contents, terminal commands, application state or browser rendering.
- A virtual file system or serialization flaw that bypasses validation, corrupts another file, or executes attacker-controlled code.
- A window-manager or cleanup flaw that keeps attacker-controlled content active after its window is closed.
- A settings or localStorage boundary flaw that deletes or exposes data outside the application's own storage namespace.

Out of scope:

- Browser vulnerabilities, operating system compromise or physical access to the machine.
- Damage caused by modified copies of the static application that do not come from this repository.
- Behavior caused solely by a user typing or pasting content into their own local browser session, unless it crosses a documented application boundary.

## Coordinated disclosure

- Acknowledgment: within 3 business days.
- Initial triage: within 14 calendar days.
- Fix or mitigation target: within 90 calendar days for confirmed reports.
- Coordinated public disclosure: up to 90 days by default, adjusted by mutual agreement when exploitation or user risk requires a different date.
