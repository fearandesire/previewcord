import { describe, expect, test } from "bun:test";
import { formatFileSize } from "../src/lib/fileSize.js";

describe("formatFileSize", () => {
	test("keeps whole bytes under 1 KB", () => {
		expect(formatFileSize(0)).toBe("0 bytes");
		expect(formatFileSize(1023)).toBe("1023 bytes");
	});

	test("uses two decimals from KB up", () => {
		expect(formatFileSize(1024)).toBe("1.00 KB");
		expect(formatFileSize(248_312)).toBe("242.49 KB");
		expect(formatFileSize(10 * 1024 * 1024)).toBe("10.00 MB");
		expect(formatFileSize(3 * 1024 ** 3)).toBe("3.00 GB");
	});

	test("treats invalid sizes as empty", () => {
		expect(formatFileSize(-1)).toBe("0 bytes");
		expect(formatFileSize(Number.NaN)).toBe("0 bytes");
	});
});
