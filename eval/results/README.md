# Eval results

Each folder holds what the agents delivered for the briefs in [tasks.ts](../tasks.ts), and a `run.json` that says how they were run. CI scores every folder again on each change.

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
