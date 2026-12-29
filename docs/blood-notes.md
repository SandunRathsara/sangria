# Sangria — Blood Notes & Verified Patterns

Maintained from Phase 0 spikes and throughout implementation. Workers may append entries under `## Known issues` (symptom, cause, fix) or spike findings where assigned.

## Verified Patterns

*(Populated in T-06 from Phase 0 spikes T-01…T-05.)*

## Spike Findings

*(T-05 magnet flow findings and T-04 push notes go here.)*

## Known issues

- **`BLOOD_DB` inside checkout refused (T-00):** Setting `BLOOD_DB=$PWD/.blood-db` fails with `cache directory ... is inside checkout`. Blood `0.0.26` already isolates stores per checkout path under `~/.cache/blood/v1/ws/`, verified with concurrent divergent builds. Leave `BLOOD_DB` unset.
- **`blood lint` rejects silent/empty catches (T-00):** `catch { _ => ... }` triggers `lint[silent_catch]` and `catch { _ => () }` triggers `lint[empty_catch_swallow]`. Name the expected error types explicitly (e.g. `std.Malformed { .. } => ...`) or log/handle errors explicitly.
- **Multi-error `catch` arms (T-00):** A catch-all arm covering multiple error types cannot inspect/print the bound variable (`err => ...`); split into per-error-type arms or ignore the error.
- **Untyped integer literals (T-00):** Blood rejects bare numeric literals without type context (e.g. `1 + 1 == 2`). Annotate the binding or suffix the literal (`1u64`, `200u16`, `0u8`).
- **Lint findings fail the gate (T-04):** `blood lint` exits non-zero on `lint[unwired_export]` when a public helper is only called by tests, and on `lint[unmarked_copy]` for a plain value struct without `@derive(Copy)`. Cause: the lint gate treats warnings as failures. Fix: keep test-only helpers `priv` (sibling `*_tests.blood` still calls them bare) and derive `Copy` on small value-only structs.
