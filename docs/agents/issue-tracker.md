# Issue Tracker — previewcord

**Platform:** GitHub Issues
**Repo:** `fearandesire/previewcord`

## Triage labels

| Label             | Meaning                                     |
| ----------------- | ------------------------------------------- |
| `needs-triage`    | Default for new issues — not yet reviewed   |
| `needs-info`      | Waiting on reporter for more detail         |
| `ready-for-agent` | Well-specified, agent can implement         |
| `ready-for-human` | Needs human judgment before proceeding      |
| `wontfix`         | Documented tradeoff in KNOWN-LIMITATIONS.md |

## Create an issue

```bash
gh issue create --title "feat: <title>" --label "needs-triage"
```

## List ready issues

```bash
gh issue list --label "ready-for-agent"
```
