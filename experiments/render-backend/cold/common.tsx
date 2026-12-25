import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Message } from "../../../packages/core/src/index.ts";
import fixture from "../../../fixtures/smoke/v2-container.json";
export const t0 = performance.now();
export const markup = renderToStaticMarkup(
	React.createElement(Message, { data: fixture as never }),
);
export const element = React.createElement(Message, { data: fixture as never });
