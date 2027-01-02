# Security Policy

Sangria is a self-hosted download manager for a personal or small trusted
Tailscale network. Its security depends on the tailnet boundary, the
loopback-only daemon and the request guard. Read
[docs/threat-model.md](docs/threat-model.md) for the trust boundaries,
protected assets, the `Host` header trade-off and the complete SEC-1..SEC-12
traceability matrix.

## Supported versions

Sangria is pre-1.0. Security fixes are made on the latest minor release line
only; older minor lines reach end of life as soon as a newer minor is
released.

| Release line | Security fixes | Status |
|---|---|---|
| Pre-1.0 (latest minor) | Yes | Supported |
| Pre-1.0 (older minors) | No | End of life |
| v1.0.0 and newer (latest minor) | Yes | Supported once released |
| v1.0.0 and newer (older minors) | No | End of life |

There are no long-term-support branches. Upgrade to the latest release with
the installer one-liner from the README. Once v1.0.0 ships, the latest minor
line continues to receive security fixes under the same policy.

## Reporting a vulnerability

Report vulnerabilities privately through GitHub Private Security Advisories:

<https://github.com/SandunRathsara/sangria/security/advisories/new>

Do not open a public issue, discussion or pull request for an unpatched
vulnerability, and do not include exploit details in a public place. Include:

- the affected Sangria version or commit;
- how the host is deployed (for example `tailscale serve`, custom
  `server.allowed_hosts`, Web Push enabled or disabled, operating system);
- a clear description of the impact and the boundary that is crossed;
- steps to reproduce, proof-of-concept details or a minimal test case;
- any suggested fix or mitigation, if you have one;
- a preferred contact name and credit preference for the advisory.

Remove real secrets, tokens, private keys and personal data from reports.
Only test hosts and tailnets you own or have explicit permission to test.

## Response expectations

This is a volunteer-maintained project; these are best-effort targets, not a
contractual guarantee.

- **Acknowledgement:** within 3 business days.
- **Initial triage:** within 10 business days, with a severity assessment
  and next steps.
- **Fix and coordinated disclosure:** we aim to ship a fix and publish a
  security advisory within 90 days of acknowledgement, or sooner when a fix
  is ready. If a fix needs longer, we will agree a disclosure date with the
  reporter and keep them updated.
- **Credit:** we are happy to credit reporters in the advisory unless they
  prefer to remain anonymous.

We do not run a paid bug bounty program.

## Trust boundary summary

- **Tailscale is the authentication and transport layer.** Sangria has no
  login or accounts. Any tailnet member whose Tailscale ACLs allow reaching
  the `tailscale serve` URL can use the full API: make the host fetch an
  allowed URL, write files into any directory the host user can write to,
  and delete those files. See
  [docs/threat-model.md](docs/threat-model.md) for the per-boundary analysis.
- **The daemon and aria2 RPC listen on loopback only.** Inbound HTTPS is
  terminated by `tailscale serve`; public exposure through Tailscale Funnel is
  not supported. The loopback HTTP API (`127.0.0.1:7264`) has no local-user
  authentication: any local account or process able to reach it has full API
  access as the host user. `0600`/`0700` file modes protect state at rest,
  not the loopback API.
- **Browser-origin protections are enforced by the request guard.** Requests
  with a disallowed `Host` are rejected with `403 forbidden_host`.
  State-changing requests require `Content-Type: application/json` and, when
  `Origin` is present, a matching origin host; `Origin` is also checked on
  `GET`/`HEAD` requests to `/api` and `/api/*`. Static page navigation ignores
  `Origin`. See [docs/api-contract.md §5](docs/api-contract.md#5-errors) for
  the error codes.
- **Downloaded inputs are untrusted.** Link validation, safe file deletion,
  path canonicalisation and fallible parsing protect against malicious
  download servers, redirectors, torrent metadata and malformed requests.
- **Blood's TLS and cryptography are pre-alpha and unaudited.** They are used
  only for outbound Web Push delivery. Inbound TLS is terminated by Tailscale
  and file transfers are performed by `aria2c`, not by the daemon. Set
  `push.enabled = false` in `config.toml` to disable Web Push and avoid the
  pre-alpha TLS/crypto path entirely.

Reports that rely on a compromised host, a host user account, Tailscale
itself or the owner deliberately granting a tailnet member access are outside
the intended trust model, but we still welcome reports that break the
documented boundaries above.
