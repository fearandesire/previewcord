import { readdirSync, readFileSync } from "node:fs";
import { validatePayload } from "@previewcord/validate";
import { describe, expect, test } from "bun:test";

const ROOT = new URL("../../../fixtures/", import.meta.url);
/** The keys of a render fixture that Discord would receive; the rest only steer the preview. */
const MESSAGE_KEYS = ["content", "embeds", "components", "flags", "poll", "attachments"];

/**
 * Coverage rows and corpus entries are checked in corpus.test.ts; these are the hand-written render
 * inputs. A fixture that is invalid on purpose does not belong in these folders.
 */
describe.each(["attachments", "classic", "components-v2", "modals", "smoke"])("%s", (dir) => {
	const files = readdirSync(new URL(`${dir}/`, ROOT)).filter((file) => file.endsWith(".json"));

	test("every fixture is accepted by validate", () => {
		const failures: string[] = [];
		for (const file of files) {
			const data = JSON.parse(readFileSync(new URL(`${dir}/${file}`, ROOT), "utf8"));
			// A fixture holds one modal, one message, or several messages of one channel view.
			const payloads = (Array.isArray(data) ? data : [data]).map(
				(message: Record<string, unknown>) =>
					message.modal ??
					Object.fromEntries(Object.entries(message).filter(([key]) => MESSAGE_KEYS.includes(key))),
			);
			const errors = payloads.flatMap((payload: unknown) =>
				validatePayload(payload).issues.filter((issue) => issue.severity === "error"),
			);
			if (errors.length)
				failures.push(`${file}: ${errors.map((i) => `${i.code} ${i.path}`).join(", ")}`);
		}
		expect(failures).toEqual([]);
	});
});
