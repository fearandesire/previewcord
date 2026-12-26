import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Message } from "../src/index.js";

const data = {
	content: "<t:1765000000:F> <t:1765000000:d>",
	author: { name: "Ticket Bot", bot: true },
	timestamp: "2025-12-06T05:46:00.000Z",
	now: "2025-12-06T12:00:00.000Z",
};

describe("locale", () => {
	test("draws en-US dates by default", () => {
		const html = renderToStaticMarkup(<Message data={data} />);
		expect(html).toContain("Saturday, December 6, 2025 at 5:46 AM");
		expect(html).toContain("12/06/2025");
	});

	test("draws day-first dates and a padded 24-hour clock in en-GB", () => {
		const html = renderToStaticMarkup(<Message data={{ ...data, locale: "en-GB" }} />);
		expect(html).toContain("Saturday, 6 December 2025 at 05:46");
		expect(html).toContain("06/12/2025");
		expect(html).toContain(">05:46</time>");
	});
});
