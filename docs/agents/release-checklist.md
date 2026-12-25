# Public-release checklist

A maintainer gate, not permission to publish. Passing CI does not authorize a release.

## Decisions only the maintainer makes

- [ ] Package names: `previewcord` and the `@previewcord` scope. Neither was on the npm registry on 2026-12-24; check again and create the `previewcord` npm organization before the first publish.
- [ ] Font policy: gg sans is proprietary and is not bundled.
- [ ] Version, changelog and publish timing.

## Review before the first publish

- [ ] Repository **and Git history** scanned for secrets, private message data, proprietary screenshots, fonts and copied code.
- [ ] Asset provenance: `THIRD_PARTY_NOTICES.md` still matches what each package bundles, and the maintainer has decided on the Discord material it lists.

- [ ] Wording implies no Discord endorsement and no pixel parity guarantee.
- [ ] A vulnerability reporting route is named in `SECURITY.md`. Turn on GitHub private reporting as soon as the repository is public.

## Reproduce on the release commit

- [ ] `bun install --frozen-lockfile`, `bun run lint`, `bun run format:check`, `bun run build`, `bun run typecheck`, `bun run test`, `bun run test:visual`.
- [ ] `bun scripts/smoke-package.ts`: publint, attw, packed consumers on Node and Bun, CLI, real PNG, and `budgets.json`.
- [ ] Inspect each tarball (`bun pm pack`): compiled JS and declarations only, `workspace:` ranges rewritten, correct `bin`.
- [ ] Publish with `bun publish --access public` (rewrites `workspace:` ranges), never `npm publish` from the workspace, and only from a separately authorized release workflow.

## Order of the first release

The docs install from npm, so **the repository must not go public before the packages are live**.

1. Publish to npm with `bun publish --access public` (scoped packages default to restricted): `validate`, `core`, `builders`, `png`, then `cli`.
2. Make the repository public straight after.
3. Run the README's commands logged out.
