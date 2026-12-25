/** The message `previewcord demo` draws. It needs no files and no network. */
export const DEMO = {
	flags: 32768,
	components: [
		{
			type: 17,
			accent_color: 16098891,
			components: [
				{
					type: 9,
					components: [
						{
							type: 10,
							content:
								"## Lantern Night is back ✨\nFold a lantern, bring a friend, and watch them all go up at once.",
						},
					],
					accessory: {
						type: 2,
						style: 5,
						label: "Map",
						emoji: { name: "📍" },
						url: "https://example.com/lantern-night/map",
					},
				},
				{
					type: 10,
					content: "**Saturday at 7:30 PM**\nMeet by the boathouse. Paper and candles are on us.",
				},
				{ type: 14 },
				{ type: 10, content: "**46** going · **12** maybe · **8** spots left" },
				{
					type: 1,
					components: [
						{ type: 2, style: 3, label: "I'm going", emoji: { name: "✅" }, custom_id: "rsvp:yes" },
						{ type: 2, style: 2, label: "Maybe", custom_id: "rsvp:maybe" },
					],
				},
			],
		},
	],
};
