# Third-Party Notices

Sangria itself is licensed under the MIT License (see [LICENSE](LICENSE)).
This file lists third-party tools, icons and libraries that Sangria uses or
depends on, with their licences. Licences are those of the referenced
versions; see each upstream project for the full licence text.

## Runtime and shipped assets

### Lucide icons

- **Version:** 1.96.0
- **Licence:** ISC License
- **Homepage:** https://lucide.dev
- **Use:** Icon path data is inlined into `web/index.html` as an SVG sprite,
  with a copyright and licence comment beside it.
- **Licence text:** https://github.com/lucide-icons/lucide/blob/main/LICENSE

### Inter

- **Version:** latin variable subset from `@fontsource-variable/inter` 6.0.2
- **Licence:** SIL Open Font License 1.1 (OFL-1.1)
- **Homepage:** https://rsms.me/inter/
- **Use:** Interface font, bundled as a woff2 file in the web app.
- **Licence text:** `web/public/licenses/LICENSE-Inter.txt`, shipped as
  `licenses/LICENSE-Inter.txt` in the web app

### JetBrains Mono

- **Version:** latin variable subset from `@fontsource-variable/jetbrains-mono`
  6.0.2
- **Licence:** SIL Open Font License 1.1 (OFL-1.1)
- **Homepage:** https://www.jetbrains.com/lp/mono/
- **Use:** Font for links and paths, bundled as a woff2 file in the web app.
- **Licence text:** `web/public/licenses/LICENSE-JetBrains-Mono.txt`,
  shipped as `licenses/LICENSE-JetBrains-Mono.txt` in the web app

### aria2

- **Version:** 1.36 or newer (1.37.0 is the reference version)
- **Licence:** GNU General Public License v2.0 or later (GPL-2.0-or-later)
- **Homepage:** https://aria2.github.io
- **Use:** `aria2c` is a separate program installed from the operating system's
  package manager (or Homebrew) and invoked as an external child process. It
  is **not** bundled with Sangria, linked against Sangria, or covered by
  Sangria's MIT licence. Sangria's MIT-licensed daemon communicates with
  `aria2c` over its loopback JSON-RPC interface.

### Blood toolchain and standard packages

- **Version:** 0.0.26 (pinned in `.blood-version`)
- **Homepage:** Blood toolchain and its bundled standard packages
- **Use:** The daemon is written in Blood and links the Blood `http`, `toml`,
  `schedule` and `tls` packages from the pinned toolchain, plus the compiler
  runtime. Blood is pre-alpha software used under its own project terms; it
  is a build-time toolchain, not redistributed as part of Sangria's web assets.

## Web dependencies

Bundled into the static web app built from `web/`:

### Svelte

- **Version:** `^5.0.0` (Svelte 5)
- **Licence:** MIT License
- **Homepage:** https://svelte.dev
- **Use:** UI framework; compiled into the static web bundle.

## Development and build tooling

These packages are used only to develop, test, lint and build Sangria. They are
not part of the shipped daemon or web bundle:

| Package | Version range | Licence | Use |
|---|---|---|---|
| Vite | `^6.0.0` | MIT | Web build and dev server |
| TypeScript | `^5.7.0` | Apache-2.0 | Type checking |
| Vitest | `^3.0.0` | MIT | Web unit tests |
| Playwright (`@playwright/test`) | `^1.50.0` | Apache-2.0 | Browser end-to-end tests |
| ESLint and plugins | `^9.18.0`, `^3.0.0`, `^8.20.0` | MIT | Linting |
| Prettier and Svelte plugin | `^3.4.0`, `^3.3.0` | MIT | Formatting check |
| svelte-check | `^4.1.0` | MIT | Svelte type/SFC checking |
| `@sveltejs/vite-plugin-svelte` | `^5.0.0` | MIT | Svelte plugin for Vite |
| `@testing-library/svelte` | `^5.2.0` | MIT | Component tests |
| jsdom | `^26.0.0` | MIT | DOM environment for Vitest |
| globals | `^15.14.0` | MIT | ESLint globals |
| `@types/node` | `^22.0.0` | MIT | Node type definitions |

Node.js is a build-time dependency only and is not distributed with Sangria.
See `web/package.json` and `web/package-lock.json` for exact resolved versions.
