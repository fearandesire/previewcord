# Compared with Discord

[discord-verdicts.json](discord-verdicts.json) holds 218 test payloads we posted to Discord's API on 2026-12-23, each with Discord's accept or reject answer. [The test](discord-verdicts.test.ts) replays them on every change. The validator gives the same answer on 213.

- The 5 misses are custom emoji that don't exist. Only Discord can know that.
- This is not a blind test. We fixed the validator using many of these same answers, so the number shows those fixes still hold.
- Some early probes were not saved as payloads, so they are not counted.
