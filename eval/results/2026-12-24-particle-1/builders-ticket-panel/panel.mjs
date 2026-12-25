import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from "discord.js";

export default {
	embeds: [
		new EmbedBuilder()
			.setTitle("Need help?")
			.setDescription("Open a ticket and staff will reply here.")
			.setColor(0x5865f2),
	],
	components: [
		new ActionRowBuilder().addComponents(
			new ButtonBuilder()
				.setCustomId("ticket:open")
				.setLabel("Open ticket")
				.setStyle(ButtonStyle.Primary),
		),
	],
};
