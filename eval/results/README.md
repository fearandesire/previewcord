# Eval results

Each folder holds what the agents delivered for the briefs in [tasks.ts](../tasks.ts) and [heldout.ts](../heldout.ts), and a `run.json` that says how they were run. CI scores every folder again on each change.

## 2026-12-25: held-out benchmark, previewcord vs no-tool

8 held-out briefs (new, never used to build the tool or skill), two arms, two models, one fresh Capy subagent per brief. Both arms had the same file and shell tools; the previewcord arm also had the `previewcord` CLI on PATH and the skill. Agents were told to stay in their task directory and not read the previewcord repository, but were not sandboxed (the 2026-12-24 runs were run the same way). The no-tool arm was told not to use or read previewcord; one GLM run looked up public discord-api-types docs for the Collapsible shape.

**Judge:** the local previewcord validator (141 rules) reports zero errors, plus the brief's checks. Payloads were **not posted to Discord**; the validator agrees with 213 of 218 payloads that were posted to Discord's API on 2026-12-23 (not a blind test). A task passes when the payload is valid and its checks pass. PNG rendering is recorded but not part of the pass condition.

The briefs were written after the tool existed and none was used to build it; three cover areas also touched by development briefs with different details (modal form, channel list, game-night poll), so read "held-out" as new rather than topic-disjoint.

| Model                                                                           | Arm         | Brief checks met | Validator clean | Passed | PNG rendered | Cost                                                |
| ------------------------------------------------------------------------------- | ----------- | ---------------- | --------------- | ------ | ------------ | --------------------------------------------------- |
| [zai/glm-5.3-flash, no-tool](2026-12-25-glm-5.3-flash-no-tool/run.json)         | no-tool     | 7/8              | 8/8             | 7/8    | 0/8          | $0.08 notional ($0 charged, BYOK; 1,063,282 tokens) |
| [zai/glm-5.3-flash, previewcord](2026-12-25-glm-5.3-flash-previewcord/run.json) | previewcord | 7/8              | 8/8             | 7/8    | 8/8          | $0.08 notional ($0 charged, BYOK; 1,867,899 tokens) |
| [particle/particle-1, no-tool](2026-12-25-particle-1-no-tool/run.json)          | no-tool     | 7/8              | 7/8             | 7/8    | 0/8          | $0 (free, no_charge; 1,204,365 tokens)              |
| [particle/particle-1, previewcord](2026-12-25-particle-1-previewcord/run.json)  | previewcord | 8/8              | 8/8             | 8/8    | 8/8          | $0 (free, no_charge; 2,186,082 tokens)              |

**The gap is small.** Pooled over both models, the previewcord arm passed 15 of 16 brief-runs and the no-tool arm 14 of 16 (one brief out of 16, or +6.25 points). Validator clean was 16 of 16 vs 15 of 16.

Per brief, the arms differed on three of 16 brief-runs:

- `faq-collapsible-v2` on particle-1, previewcord passed: the no-tool arm wrote the new Collapsible component as type 18 (Label), which the validator rejected (`COMPONENT_NOT_ALLOWED_HERE`); the previewcord arm took type 24 from the skill. GLM's no-tool arm looked up the public API type and passed the same brief.
- `deploy-status-embed` on GLM, previewcord passed: the no-tool arm used a plain code fence instead of an `ansi` block (payload valid).
- `giveaway-panel` on GLM, no-tool passed: the previewcord arm set the color to 16707420 (0xFEEF5C) instead of the asked 0xFEE75C (16705372) (payload valid).

So the net +1 is two extra passes and one loss; both GLM arms were validator-clean 8/8. On particle-1, the previewcord arm was valid on 8 of 8 and rendered a PNG for 8 of 8 (no-tool rendered none, as it had no previewcord).

Total recorded cost for the 32 brief-runs was $0.16 notional ($0 charged; the free model cost $0). Rerun with the commands in [eval/README.md](../README.md#held-out-benchmark-no-tool-vs-previewcord) and `bun --conditions=@previewcord/source eval/benchmark.ts table eval/results`.

## 2026-12-24

**44 of 45 tasks right on the first try** (16 + 16 + 12 of 13), one fresh agent per task with no help.

CLI and skill from commit 3a314ca. A task passes when the payload loads, breaks no Discord limit, has what the brief asked for, and the agent drew a picture of it.

| Model                                                                     | Passed           | Not run |
| ------------------------------------------------------------------------- | ---------------- | ------- |
| [DeepSeek V4.1 Flash, free](2026-12-24-deepseek-v4.1-flash-free/run.json) | 16 of 16         | 0       |
| [particle-1](2026-12-24-particle-1/run.json)                              | 16 of 16         | 0       |
| [MiMo V2.6 Flash, free](2026-12-24-mimo-v2.6-flash-free/run.json)         | 12 of the 13 run | 3       |

MiMo's one failure was the role picker brief. Three of its tasks never started because the provider refused the free route, so they are not in the 45.

The agents were told to stay in their task folder but were not sandboxed. Runs that a machine restart or the provider cut off before they delivered anything were run again; each model's `run.json` says which.

CI checks the payloads, not the pictures: the PNG requirement was checked when the agents ran and the PNGs are not committed.
