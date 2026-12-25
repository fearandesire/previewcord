import { describe, expect, test } from "bun:test";
import { validatePayload } from "../src/index.js";
import verdicts from "./discord-verdicts.json" with { type: "json" };

/**
 * Payloads posted to Discord's API on 2026-12-23, with its accept or reject answer. The validator
 * was fixed against many of these answers, so this guards those fixes; it is not a blind sample.
 * The one known kind of mismatch: a custom emoji that does not exist, which needs Discord to check.
 */
const UNKNOWN_EMOJI = [
	"emoji bad id",
	'btn emoji {"id":"1","name":"x"}',
	'btn emoji {"id":1000000000,"name":"x"}',
	'btn emoji {"id":"1000000000000000000","name":"nope"}',
	"opt emoji bad id",
];

describe("agreement with Discord's recorded answers", () => {
	test(`${verdicts.length - UNKNOWN_EMOJI.length} of ${verdicts.length} agree`, () => {
		const differ = verdicts
			.filter((v) => validatePayload(v.payload).ok !== (v.discord === "accept"))
			.map((v) => v.name);
		expect(verdicts).toHaveLength(218);
		expect(differ.sort()).toEqual([...UNKNOWN_EMOJI].sort());
	});
});
