#!/usr/bin/env bash
# Publishes every public package to npm. Safe to run again after a partial failure:
# versions already on npm are skipped. Run it by hand, or from .github/workflows/release.yml.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

fail() {
	echo "publish: $*" >&2
	exit 1
}

git fetch --quiet origin main
[[ -z "$(git status --porcelain)" ]] || fail "the working tree has uncommitted or untracked files"
if [[ -n "${GITHUB_ACTIONS:-}" ]]; then
	git merge-base --is-ancestor HEAD origin/main || fail "this tag is not on main"
else
	[[ "$(git rev-parse HEAD)" == "$(git rev-parse origin/main)" ]] || fail "HEAD is not origin/main"
fi

packages=(validate core builders png cli)
for dir in "${packages[@]}"; do
	version="$(node -p "require('./packages/$dir/package.json').version")"
	if [[ -n "${GITHUB_ACTIONS:-}" && "v$version" != "$GITHUB_REF_NAME" ]]; then
		fail "tag $GITHUB_REF_NAME does not match packages/$dir version $version"
	fi
done

bun install --frozen-lockfile
bun run build

# In Actions the smoke check runs in its own job, which cannot request a publish token,
# and npm signs in through trusted publishing.
if [[ -z "${GITHUB_ACTIONS:-}" ]]; then
	bun scripts/smoke-package.ts
	npm whoami >/dev/null 2>&1 || npm login
fi

packed="$(mktemp -d)"
trap 'rm -rf "$packed"' EXIT

# Pack everything before publishing anything. bun rewrites workspace:* to real versions
# (npm does not), taking them from bun.lock, so compare them with the manifests.
for dir in "${packages[@]}"; do
	(cd "packages/$dir" && bun pm pack --quiet --filename "$packed/$dir.tgz" >/dev/null)
	tar -xOzf "$packed/$dir.tgz" package/package.json | node -e '
		const manifest = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
		for (const [name, range] of Object.entries(manifest.dependencies ?? {})) {
			if (!name.startsWith("@previewcord/")) continue;
			const local = require(`./packages/${name.split("/")[1]}/package.json`).version;
			if (range !== local) {
				console.error(`publish: ${manifest.name} packed ${name}@${range}, expected ${local}. Run bun install and commit bun.lock.`);
				process.exit(1);
			}
		}'
done

for dir in "${packages[@]}"; do
	name="$(node -p "require('./packages/$dir/package.json').name")"
	version="$(node -p "require('./packages/$dir/package.json').version")"
	if found="$(npm view "$name@$version" version 2>"$packed/view.log")"; then
		if [[ "$found" == "$version" ]]; then
			echo "skip $name@$version: already on npm"
			continue
		fi
	elif ! grep -q E404 "$packed/view.log"; then
		cat "$packed/view.log" >&2
		fail "could not ask npm whether $name@$version exists"
	fi
	npm publish "$packed/$dir.tgz" --access public ${GITHUB_ACTIONS:+--provenance}
done

echo "publish: done"
