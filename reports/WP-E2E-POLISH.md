## STATUS

blocked

Acceptance exited 1 on nemeton. The only failing test was
`touch_targets_are_at_least_44px` in `web/e2e/mock/layout.spec.ts:212`.
At line 246 the test checks the Add dialog after filling Links. The
`smallTargets` helper at line 58 includes every input with a nonzero
box, including the visually hidden torrent picker.

The picker in `web/src/components/LinkInput.svelte:382–402` uses
`aria-hidden="true"` and `tabindex="-1"`. Its `.visually-hidden` class
in `web/src/app.css:77` leaves a 1 × 1 px box. The separate visible
**Choose .torrent files** button activates it. The failure identifies
that hidden box. Both the component and the mock suite are outside
this assignment, so I stopped without changing either. The component
owner could use a fully hidden native picker behind the button and
verify keyboard, touch and file selection with the existing tests.

## COMMIT

`7a621ce0996d7ae0791913519db15b9e67f97138` on `v0.4.0/wp-e2e-polish`.

## FILES CHANGED

- `scripts/e2e.sh` and `scripts/fixture-server.mjs`
- `web/e2e/real/features.spec.ts` and `web/e2e/real/helpers.ts`
- `web/scripts/capture-screens.mjs` and eight changed PNGs under
  `docs/design/screens/`. The empty list and Locations were byte-identical.
- `README.md` and `docs/STATUS.md`
- `reports/WP-E2E-POLISH.md` in the follow-up report commit

## ACCEPTANCE OUTPUT

`./scripts/check.sh all && ./scripts/e2e.sh && (cd web && npx playwright test e2e/mock/)`

Daemon 254 passed, Vitest 229 passed, compressed bundle 187.8 KiB,
ShellCheck clean and all five installer groups passed. Real Playwright
passed 13 with the existing offline AT-14 skip and zero orphan aria2
processes. All six new real tests passed. Mock Playwright passed 32
and failed one. Separately, `npm run build && npm run screens` produced
ten captures without console or page errors.

Last 30 lines

```text

    Error: add, links

    expect(received).toEqual(expected) // deep equality

    - Expected  - 1
    + Received  + 3

    - Array []
    + Array [
    +   "visually-hidden s-501f399KKJzQ \"\" 1.0x1.0",
    + ]

      213 |     const page = await phonePage(browser, 390, 844);
      214 |     const check = async (where: string) => {
    > 215 |       expect(await smallTargets(page), where).toEqual([]);
          |                                               ^
      216 |     };
      217 |     await page.goto(`${baseUrl}/`);
      218 |     expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
        at check (/home/omega/.t3/worktrees/sangria/v0.4.0-wp-e2e-polish-2bbd3fcd918b0e3a/web/e2e/mock/layout.spec.ts:215:47)
        at /home/omega/.t3/worktrees/sangria/v0.4.0-wp-e2e-polish-2bbd3fcd918b0e3a/web/e2e/mock/layout.spec.ts:246:5

    Error Context: test-results/mock-layout-layout-and-tou-9e015-h-targets-are-at-least-44px-chromium/error-context.md

    Error Context: test-results/mock-layout-layout-and-tou-9e015-h-targets-are-at-least-44px-chromium/error-context.md

  1 failed
    [chromium] › e2e/mock/layout.spec.ts:212:3 › layout and touch targets with mock daemon › touch_targets_are_at_least_44px
  32 passed (1.6m)
```

## DEVIATIONS FROM THE BRIEF

The acceptance command did not exit 0. Two Docker runs missed installer
health timing windows. The final run used the harness's supported Podman
runtime with temporary memory-backed storage and the same Ubuntu 24.04
image from Docker. All installer checks ran with their original timeouts.

The doctor subprocess uses a private PATH containing the real aria2c
and df. This keeps the temporary port independent of the host tailnet.
The harness requires `OK disk_space:` and permits exit 1 only for the
two exact missing-Tailscale diagnostics.

The Settings capture ends after Storage, above the build-specific About
rows. The branch still declares version 0.3.0. Version files are unchanged.

## QUESTIONS

None.

## NOTES ADDED TO blood-notes.md

None.
