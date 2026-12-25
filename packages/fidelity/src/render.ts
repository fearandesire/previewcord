import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Message, Modal } from "@previewcord/core";
import { renderMessageToPng, renderModalToPng } from "@previewcord/png";
import type { RenderInput } from "./toRender.js";

/** The components' own markup for this input, before the PNG pipeline inlines emoji. */
export function renderInputToHtml(input: RenderInput): string {
	return renderToStaticMarkup(
		input.kind === "message"
			? React.createElement(Message, { data: input.message })
			: React.createElement(Modal, { modal: input.modal, theme: input.theme }),
	);
}

/** Renders one fixture through the shipped PNG pipeline. */
export function renderInputToPng(
	input: RenderInput,
	opts: { deviceScaleFactor: number; viewportWidth: number; fontCss?: string },
): Promise<Buffer> {
	return input.kind === "message"
		? renderMessageToPng(input.message, opts)
		: renderModalToPng({ modal: input.modal, theme: input.theme }, opts);
}
