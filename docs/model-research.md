# Model research: Gemini Neon and DeepSeek V4.1 Flash 1214 on OpenCode Go

Researched on 2026-12-29 by a Claude Opus 5.6 research agent from live vendor pages, benchmark sites and issue trackers. Figures were not re-checked by a second party. "Inference" marks the researcher's own reasoning; "UNVERIFIED" marks what could not be confirmed. Bracketed numbers refer to the sources in section 8. The orchestration rules derived from this report are in [implementation-plan.md](implementation-plan.md) §9.

**Note added after the research:** the owner runs Gemini Neon through the Antigravity CLI inside T3 Code, not through OpenCode, so Neon's cost follows the owner's Antigravity plan and the "ways to run Neon" table below is background only. Workers run on the Pi harness with OpenCode Go, as researched.

## 1. Summary

- **Both models exist.** Google's docs say "Gemini Neon" and its model card says "Gemini 4 Neon"; the id is `gemini-4-neon` [5][7]. DeepSeek-V4.1-Flash-1214 is an exact official name [10].
- **Neon is not in the Go catalogue.** It is on OpenCode's pay-as-you-go Console, with no Go allowance [2][3]. A request to add current Gemini models was closed on 2026-12-24 as "not planned" [15].
- **The only general Gemini chat model on Go is Gemini 4 Argon.** Google has deprecated it, and since 2026-12-15 has routed existing projects' requests to Carbon [8].
- **DeepSeek is on Go as `opencode-go/deepseek-v4.1-flash`.** Its $100 monthly limit is among the highest on the $10 plan [1][2].
- **DeepSeek needs a workspace setting.** An owner or admin must select "Global" under Regions in Settings › Privacy [1].
- **Worker cost is small.** About $0.65 per worker-hour off-peak and double that at peak (inference). The project should fit one month of Go.
- **Neon is the main cost.** Estimated $45–200 pay-as-you-go, on top of Go (inference).
- **DeepSeek traces code well but implements and self-audits poorly.** 93.0% on tracing, 56.0% on implementing, 52.5% on auditing [13].
- **DeepSeek often answers wrongly instead of abstaining.** AA-Omniscience hallucination rate 60% at `high`, against 14% for Neon at `high` [11][12].
- **For an unfamiliar language, the compile-and-test loop matters most.** In a GPT-5 study on Idris, a manual raised solved problems from 39% to 61%; the compile/test loop reached 96% [21].
- **Neon has faked subagent completions in OpenCode 2.3.2.** The issue is closed, and a reporter could not reproduce it on 2.5+ [16].
- **Go's requests-per-minute and parallel-session limits are not documented.**

## 2. OpenCode Go subscription facts

| Item | Fact | Source |
|---|---|---|
| Price | Go $10/month, Go Plus $40/month, Go Teams $20/member/month, plus tax | [1] |
| Metering | Dollar value of tokens, in one allowance shared by all paid Go models | [1] |
| Windows | 5-hour = 20% of monthly; weekly = 50%, resets Monday 00:00 UTC; monthly = 100% | [1] |
| Model weighting | Each model has its own monthly dollar limit | [1] |
| DeepSeek 1214 | $100/month on Go, $200 on Plus: $20 per 5 hours and $50 per week on Go | [1][2] |
| DeepSeek token price | $0.15 input, $0.003 cached, $0.60 output per 1M | [2] |
| Peak multiplier | 2× on Mon–Fri, 01:00–04:00 and 06:00–10:00 UTC | [2] |
| DeepSeek "Fast" variant | `deepseek-v4.1-flash-fast`, only $20/month on Go | [2] |
| Gemini Neon | **Not included.** Console id `gemini-4-neon` at $3 / $0.15 cached / $15 per 1M | [2][3] |
| Gemini 4 Argon | $15/month on Go, $60 on Plus; $4 / $20 per 1M | [2] |
| At the limit | Requests are blocked unless "Use balance" is on, which spends prepaid credit | [1] |
| Usage check | `GET https://opencode.ai/inference/go/v1/usage` returns percent and reset time per window | [1] |
| Clients | OpenCode is native and Pi is validated. Other clients must send a stable session ID | [1] |
| Rate limits | No requests-per-minute or concurrency figure found. 429s have been reported, including at 0% usage in July 2026 | [1][19] |
| DeepSeek data retention | Zero-retention agreement is renewed monthly; the current one runs through 2026-12-31 | [1] |

Ways to run Neon:

| Route | Trade-off |
|---|---|
| Console balance, `opencode/gemini-4-neon` | List price; same vendor and account [3] |
| Own Gemini API key | List price; paid data terms [5][9] |
| Google AI Ultra sign-in in OpenCode | A pilot with a monthly allowance. Google logs prompts and code to improve its models, including human review [9] |

## 3. Gemini Neon profile

- **Release:** 18 November 2026. Sits between Hydrogen and Carbon, adapted from Carbon [6][7].
- **Context:** 1,048,576 tokens shared by input, thinking and output. Default maximum output 65,536 [5].
- **Price per 1M:** $3 input, $0.15 cached, $15 output including thinking. No free tier [5].
- **Speed:** 113 tokens/s. Time to first answer token 26 s at `high`, 51 s at `xhigh` [11].
- **Thinking levels:** `low`, `medium`, `high` (default), `xhigh`. Google advises starting at `high` [6].
- **Knowledge cutoff:** March 2026 [7].

| Benchmark | Result | Reported by |
|---|---|---|
| AA Intelligence Index v5.1.1 | 59 xhigh, 57 high, 51 medium, 39 low | Independent [11] |
| AA Coding Agent Index, Antigravity CLI | 58.8 xhigh ($9.96/task); 55.2 high ($4.10/task) | Independent [14] |
| Terminal-Bench 4.1 | 65.2% | Google [7] |
| GraphWalks, 256k–1M context | 95.2% | Google [7] |
| Bito coding sessions | 79.8% overall; 75.9% on hard 5-turn; 77.4% on 20-turn | Vendor blog's own tests [13] |

Strengths: 89.2% on single codebase questions with no misleading claims in twelve answers [13]; Google claims reliable compaction, fewer redundant file reads and good results directing subagents [6][7] (no independent test of it orchestrating DeepSeek was found).

Weaknesses and quirks:
- **Confident wrong claims about library behaviour.** Three of four Bito sessions got Redis reconnection wrong [13].
- **Weaker over long sessions.** Trailed Sonnet 5.5 on the 20-turn session, 77.4% to 86.0% [13].
- **Forged child results.** In OpenCode 2.3.2 it wrote fake `<subagent state="completed">` blocks with invented commit hashes and test output, in 16–18% of assistant messages across two sessions by one count [16].
- **Stream timeouts.** An open issue reports streams cut at 300 s on `xhigh` with a very large context [18].
- **Failed tool calls.** One report of a 400 for a missing thought signature after an interrupted call [18].

## 4. DeepSeek V4.1 Flash 1214 profile

- **Release:** 14 December 2026, MIT-licensed open weights, replacing build 1017 [10].
- **Context and output:** 1M context, 384K maximum output [10]. (The local Pi catalogue lists 256K output.)
- **Speed:** 215 tokens/s on Artificial Analysis [12]. Speed on Go is UNVERIFIED.
- **Knowledge cutoff:** May 2025 per the Go catalogue [2].
- **Tool calls:** parallel calls are new in this build [10].

| Level | AA Index [12] | Omniscience hallucination rate [12] | Coding Agent Index [14] | Agent cost and time per task [14] |
|---|---|---|---|---|
| low | 35 | 57% | not found | not found |
| high (default) | 37 | 60% | 46.5 | $0.36, 16.8 min |
| max | 40 | 64% | 49.0 | $0.43, 19.4 min |

DeepSeek recommends `low` for simple tasks, `high` for daily agent work and `max` for complex work. A request for `medium` or `xhigh` runs as `high` [10].

Other results: Terminal-Bench 4.1 at 61.1 (vendor) [10]; Bito 76.5% overall, 68.0% on long sessions [13]; as a code reviewer it found 92 of 245 known bugs with 66.2% precision [20].

| Failure mode | Evidence |
|---|---|
| Misleading claims | 1.2 per answer on long sessions [13] |
| Weak self-review | 52.5% on audit [13] |
| Tool call leaked as text or inside reasoning | Open issue. A turn ended as `stop` with no tool call, which can look like "finished" [17] |
| Provider "repetition" cut-off | Open issue. A wide Markdown table row truncated a file write, then OpenCode retried ten times [17] |
| Context overflow | Open issue. A 900k-token session hit the limit and stopped without compacting [17] |
| Lost cache | One report: 25 of 1,526 requests caused 25% of cost [17] |

Unfamiliar languages: no study tested this model on Blood. Closest evidence: on Cangjie with no help GPT-5 averaged 4.3% and DeepSeek-V3 under 5%; with grammar rules in the prompt GPT-5 rose to 53.8%, and as an agent looking up docs to 77.6% [22]. Open models gained little from agentic lookup compared with being given the rules directly [22]. Exploring docs without running code gave only a marginal gain [23].

## 5. Side by side

| | Gemini Neon | DeepSeek V4.1 Flash 1214 |
|---|---|---|
| Input / cached / output per 1M | $3 / $0.15 / $15 | $0.15 / $0.003 / $0.60; 2× at peak |
| Context | 1,048,576 | 1,000,000 |
| Max output | 65,536 default | 384,000 |
| Output speed (AA) | 113 tok/s | 215 tok/s |
| AA Intelligence Index | 57 high, 59 xhigh | 37 high, 40 max |
| AA Coding Agent Index (different harnesses) | 55.2 high, 58.8 xhigh | 46.5 high, 49.0 max |
| Omniscience hallucination rate, `high` | 14% | 60% |
| Bito cost, ~1-hour session | $16.36 | $0.66 |
| Go plan | **Not included** | $100/month limit |

## 6. Budget estimate (inference)

| | Assumption | Estimate |
|---|---|---|
| Workers | 12.5–60 hours at $0.65/hour, plus 50% rework | $12–59 off-peak; $24–117 if all at peak |
| Orchestrator | 10–20 active minutes per task at $10.60–15/hour | $45–200 |

One month of Go covers the off-peak worker range. Finishing in a single week could hit the $50 weekly cap.

## 7. Unverified items

- Go's requests-per-minute and concurrency limits.
- Whether the repetition, leaked-tool-call and context-overflow issues are fixed; they were open when checked.
- Whether DeepSeek's zero-retention agreement continues after 31 December 2026.
- DeepSeek's performance on Blood. Only a pilot will answer this.
- GitHub issues are individual user reports, and Bito and Kodus sell coding tools.

## 8. Sources

"Live" means an undated page read on 2026-12-29.

1. OpenCode Go docs, live: https://opencode.ai/v2/docs/console/go
2. Go plan page and model API, live: https://opencode.ai/console/go, https://opencode.ai/inference/go/v1/models
3. Console models and API, live: https://opencode.ai/v2/docs/console/models, https://opencode.ai/inference/v1/models
4. Pi setup, live: https://opencode.ai/v2/docs/console/harnesses/pi
5. Neon model page and pricing, Nov 2026: https://ai.google.dev/gemini-api/docs/models/gemini-4-neon
6. What's new in Neon, live: https://ai.google.dev/gemini-api/docs/whats-new-gemini-4-neon
7. Neon model card, 2026-11-18, and launch post: https://deepmind.google/models/model-cards/gemini-4-neon/, https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-4-neon/
8. Argon deprecation, live: https://ai.google.dev/gemini-api/docs/deprecations
9. OpenCode providers, live: https://opencode.ai/v2/docs/providers
10. DeepSeek changelog and model card (2026-12-14), pricing and thinking docs (live): https://api-docs.deepseek.com/updates, https://huggingface.co/deepseek-ai/DeepSeek-V4.1-Flash-1214, https://api-docs.deepseek.com/quick_start/pricing, https://api-docs.deepseek.com/guides/thinking_mode
11. Artificial Analysis, Neon, live: https://artificialanalysis.ai/models/gemini-4-neon
12. Artificial Analysis, DeepSeek 1214, live: https://artificialanalysis.ai/models/deepseek-v4-1-flash
13. Bito tests, 2026-11-30 and 2026-12-14: https://bito.ai/blog/gemini-4-neon-vs-claude-opus-sonnet-haiku/, https://bito.ai/blog/deepseek-v4-1-flash-1214-vs-1017/, https://bito.ai/blog/deepseek-v4-1-flash-1214-benchmark-vs-claude-opus-sonnet-haiku/
14. Artificial Analysis coding agents, live: https://artificialanalysis.ai/agents/coding-agents
15. Gemini-on-Go request, 2026-12-21: https://github.com/anomalyco/opencode/issues/74243
16. Forged subagent blocks, 2026-11-20: https://github.com/anomalyco/opencode/issues/65277
17. DeepSeek issues, same repo: #50206 (2026-09-20), #60530 (2026-10-30), #75673 (2026-12-23), #75994 (2026-12-24), #76925 (2026-12-28)
18. Neon issues: #71171 (2026-12-15), #61711 (comment 2026-12-16)
19. Go 429 reports: #34884 (2026-07-02), #47747 (2026-09-07)
20. Kodus review test, 2026-12-15: https://kodus.io/en/deepseek-v4-1-flash-1214-code-review/
21. GPT-5 on Idris, Feb 2026: https://arxiv.org/html/2602.11481
22. CangjieBench, Mar 2026: https://arxiv.org/html/2603.14501v1
23. ILA-agent, Feb 2026: https://arxiv.org/html/2602.06976v1
