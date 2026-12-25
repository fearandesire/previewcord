import {
	type Ctx,
	type Json,
	checkCount,
	checkLength,
	checkMax,
	checkRange,
	checkText,
	field,
	idx,
	isInt,
	isObject,
	key,
	report,
} from "./context.js";
import { I, R } from "./rules.js";
import { isWebUrl } from "./url.js";

export const T = {
	ACTION_ROW: 1,
	BUTTON: 2,
	STRING_SELECT: 3,
	TEXT_INPUT: 4,
	USER_SELECT: 5,
	ROLE_SELECT: 6,
	MENTIONABLE_SELECT: 7,
	CHANNEL_SELECT: 8,
	SECTION: 9,
	TEXT_DISPLAY: 10,
	THUMBNAIL: 11,
	MEDIA_GALLERY: 12,
	FILE: 13,
	SEPARATOR: 14,
	CONTAINER: 17,
	LABEL: 18,
	FILE_UPLOAD: 19,
	RADIO_GROUP: 21,
	CHECKBOX_GROUP: 22,
	CHECKBOX: 23,
	COLLAPSIBLE: 24,
	OVERFLOW_MENU: 25,
	MENU_ACTION_ITEM: 26,
	COLOR_PICKER: 28,
} as const;

// Component type table (reference.mdx L43-L66): name and the docs line of its row.
const TYPE_INFO: Record<number, { name: string; row: number; modal: boolean; message: boolean }> = {
	1: { name: "Action Row", row: 43, message: true, modal: true },
	2: { name: "Button", row: 44, message: true, modal: false },
	3: { name: "String Select", row: 45, message: true, modal: true },
	4: { name: "Text Input", row: 46, message: false, modal: true },
	5: { name: "User Select", row: 47, message: true, modal: true },
	6: { name: "Role Select", row: 48, message: true, modal: true },
	7: { name: "Mentionable Select", row: 49, message: true, modal: true },
	8: { name: "Channel Select", row: 50, message: true, modal: true },
	9: { name: "Section", row: 51, message: true, modal: false },
	10: { name: "Text Display", row: 52, message: true, modal: true },
	11: { name: "Thumbnail", row: 53, message: true, modal: false },
	12: { name: "Media Gallery", row: 54, message: true, modal: false },
	13: { name: "File", row: 55, message: true, modal: false },
	14: { name: "Separator", row: 56, message: true, modal: false },
	17: { name: "Container", row: 57, message: true, modal: false },
	18: { name: "Label", row: 58, message: false, modal: true },
	19: { name: "File Upload", row: 59, message: false, modal: true },
	21: { name: "Radio Group", row: 60, message: false, modal: true },
	22: { name: "Checkbox Group", row: 61, message: false, modal: true },
	23: { name: "Checkbox", row: 62, message: false, modal: true },
	24: { name: "Collapsible", row: 63, message: true, modal: false },
	25: { name: "Overflow Menu", row: 64, message: true, modal: false },
	26: { name: "Menu Action Item", row: 65, message: true, modal: false },
	28: { name: "Color Picker", row: 66, message: false, modal: true },
};

const typeName = (t: number): string => `${TYPE_INFO[t]?.name ?? "Unknown"} (type ${t})`;

// Sentences that state where a component type may be placed.
const PLACEMENT_LINE: Record<number, number> = {
	2: 170,
	3: 296,
	4: 493,
	5: 607,
	6: 856,
	7: 1076,
	8: 1312,
	11: 1676,
	19: 2226,
	21: 2343,
	22: 2438,
	23: 2541,
	24: 2035,
	25: 2625,
	26: 2723,
	28: 2776,
};

// "To use this component in messages you must send the message flag 1 << 15".
export const V2_FLAG_LINE: Record<number, number> = {
	9: 1504,
	10: 1589,
	11: 1681,
	12: 1761,
	13: 1832,
	14: 1894,
	17: 1943,
	24: 2042,
	25: 2630,
};

const SELECTS = new Set<number>([3, 5, 6, 7, 8]);

export type Placement =
	| "messageTop"
	| "container"
	| "collapsibleItem"
	| "actionRow"
	| "modalActionRow"
	| "sectionComponents"
	| "sectionAccessory"
	| "overflowGroup"
	| "modalTop"
	| "label";

const PLACEMENTS: Record<Placement, { types: readonly number[]; docs: string; where: string }> = {
	// Legacy messages only allow action rows (L2959); V2 adds the "top-level" components.
	messageTop: {
		types: [1, 9, 10, 12, 13, 14, 17, 24],
		docs: R(2959),
		where: "at the top level of a message",
	},
	container: { types: [1, 10, 9, 12, 14, 13, 24], docs: R(1958), where: "inside a Container" },
	collapsibleItem: {
		types: [1, 9, 10, 12, 13, 14],
		docs: R(2067),
		where: "inside a Collapsible item",
	},
	actionRow: { types: [2, 25, 3, 5, 6, 7, 8], docs: R(115), where: "inside a message Action Row" },
	modalActionRow: { types: [4], docs: R(102), where: "inside a modal Action Row" },
	sectionComponents: { types: [10], docs: R(1522), where: "in a Section's components" },
	sectionAccessory: { types: [2, 11, 25], docs: R(1529), where: "as a Section accessory" },
	overflowGroup: { types: [26], docs: R(2648), where: "inside an Overflow Menu group" },
	modalTop: { types: [18, 10, 1], docs: I(323), where: "at the top level of a modal" },
	label: { types: [4, 3, 5, 6, 7, 8, 19, 21, 22, 23, 28], docs: R(2146), where: "inside a Label" },
};

function placementHint(type: number, placement: Placement, modal: boolean): string {
	const info = TYPE_INFO[type];
	if (info && (modal ? !info.modal : !info.message)) {
		return modal
			? `Remove the ${info.name}; it can only be used in messages.`
			: `Remove the ${info.name}; it can only be used in modals.`;
	}
	if (SELECTS.has(type)) {
		return modal
			? "Wrap the select in a Label (type 18) instead."
			: "Put the select alone inside an Action Row (type 1).";
	}
	switch (type) {
		case T.BUTTON:
			return "Put the button inside an Action Row (type 1) or use it as a Section accessory.";
		case T.TEXT_INPUT:
			return "Wrap the text input in a Label (type 18) inside a modal.";
		case T.THUMBNAIL:
			return "Use the thumbnail as a Section's accessory.";
		case T.MENU_ACTION_ITEM:
			return "Put the menu action item inside an Overflow Menu group.";
		case T.CONTAINER:
			return "Move the container's children up one level; a Container cannot contain a Container.";
		case T.COLLAPSIBLE:
			return "Move the Collapsible to the top level or into a Container; Collapsibles cannot nest.";
	}
	const allowed = PLACEMENTS[placement].types.map(typeName).join(", ");
	return `Replace it with one of the components allowed here: ${allowed}.`;
}

function placementDocs(type: number, placement: Placement, modal: boolean): string {
	const info = TYPE_INFO[type];
	if (info && (modal ? !info.modal : !info.message)) return R(info.row);
	if (placement === "messageTop" && type !== T.CONTAINER) {
		return PLACEMENT_LINE[type] !== undefined
			? R(PLACEMENT_LINE[type])
			: PLACEMENTS[placement].docs;
	}
	if (type === T.CONTAINER || (type === T.COLLAPSIBLE && placement !== "collapsibleItem")) {
		return PLACEMENTS[placement].docs;
	}
	return PLACEMENT_LINE[type] !== undefined ? R(PLACEMENT_LINE[type]) : PLACEMENTS[placement].docs;
}

/** Deep-scans a components tree for Components V2 types; returns the first path found. */
export function findV2Component(
	value: unknown,
	path: string,
): { path: string; type: number } | undefined {
	if (Array.isArray(value)) {
		for (let i = 0; i < value.length; i++) {
			const hit = findV2Component(value[i], idx(path, i));
			if (hit) return hit;
		}
		return undefined;
	}
	if (!isObject(value)) return undefined;
	if (isInt(value.type) && V2_FLAG_LINE[value.type] !== undefined) {
		return { path, type: value.type };
	}
	for (const k of ["components", "accessory", "component", "items", "groups"]) {
		if (k in value) {
			const hit = findV2Component(value[k], key(path, k));
			if (hit) return hit;
		}
	}
	return undefined;
}

export function validateComponentList(
	ctx: Ctx,
	list: unknown[],
	path: string,
	placement: Placement,
): void {
	list.forEach((c, i) => validateComponent(ctx, c, idx(path, i), placement));
}

function validateComponent(ctx: Ctx, c: unknown, path: string, placement: Placement): void {
	if (!isObject(c)) {
		report(
			ctx,
			"INVALID_TYPE",
			path,
			"A component must be an object.",
			"Replace this entry with a component object that has a numeric type.",
			{ docs: R(73) },
		);
		return;
	}
	const type = field(ctx, c, "type", path, "integer", R(75), true);
	if (type === undefined) return;
	const modal = ctx.kind === "modal";
	if (!TYPE_INFO[type]) {
		report(
			ctx,
			"UNKNOWN_COMPONENT_TYPE",
			key(path, "type"),
			`Component type ${type} is not a documented component type.`,
			"Use a documented component type number (1-14, 17-19, 21-26, 28).",
		);
		return;
	}
	ctx.componentCount++;
	const allowed =
		placement === "messageTop" && !ctx.v2 ? [T.ACTION_ROW as number] : PLACEMENTS[placement].types;
	if (!allowed.includes(type)) {
		report(
			ctx,
			"COMPONENT_NOT_ALLOWED_HERE",
			path,
			`${typeName(type)} cannot be placed ${PLACEMENTS[placement].where}.`,
			placementHint(type, placement, modal),
			{ docs: placementDocs(type, placement, modal) },
		);
	}
	checkComponentId(ctx, c, path);

	switch (type) {
		case T.ACTION_ROW:
			return actionRow(ctx, c, path, modal);
		case T.BUTTON:
			return button(ctx, c, path);
		case T.STRING_SELECT:
		case T.USER_SELECT:
		case T.ROLE_SELECT:
		case T.MENTIONABLE_SELECT:
		case T.CHANNEL_SELECT:
			return select(ctx, c, path, type, modal);
		case T.TEXT_INPUT:
			return textInput(ctx, c, path, placement);
		case T.SECTION:
			return section(ctx, c, path);
		case T.TEXT_DISPLAY:
			return textDisplay(ctx, c, path);
		case T.THUMBNAIL:
			return thumbnail(ctx, c, path);
		case T.MEDIA_GALLERY:
			return mediaGallery(ctx, c, path);
		case T.FILE:
			return file(ctx, c, path);
		case T.SEPARATOR:
			return separator(ctx, c, path);
		case T.CONTAINER:
			return container(ctx, c, path);
		case T.COLLAPSIBLE:
			return collapsible(ctx, c, path);
		case T.OVERFLOW_MENU:
			return overflowMenu(ctx, c, path);
		case T.MENU_ACTION_ITEM:
			return menuItem(ctx, c, path);
		case T.LABEL:
			return labelComponent(ctx, c, path);
		case T.FILE_UPLOAD:
			return fileUpload(ctx, c, path);
		case T.RADIO_GROUP:
			return radioGroup(ctx, c, path);
		case T.CHECKBOX_GROUP:
			return checkboxGroup(ctx, c, path);
		case T.CHECKBOX:
			customId(ctx, c, path, R(2549), true);
			field(ctx, c, "default", path, "boolean", R(2550));
			return;
		case T.COLOR_PICKER:
			return colorPicker(ctx, c, path);
	}
}

function checkComponentId(ctx: Ctx, c: Json, path: string): void {
	if (c.id === undefined || c.id === null) return;
	const id = field(ctx, c, "id", path, "integer", R(76));
	if (id === undefined) return;
	const p = key(path, "id");
	if (id < -2147483648 || id > 2147483647) {
		report(
			ctx,
			"COMPONENT_ID_INVALID",
			p,
			`Component id ${id} does not fit in a 32-bit integer.`,
			"Use a smaller id, or omit id and let Discord assign one.",
			{ actual: id },
		);
		return;
	}
	// id 0 is treated as empty and replaced by the API.
	if (id === 0) return;
	const first = ctx.componentIds.get(id);
	if (first !== undefined) {
		report(
			ctx,
			"DUPLICATE_COMPONENT_ID",
			p,
			`Component id ${id} is already used at ${first}.`,
			"Give this component a different id, or omit id so Discord assigns one.",
		);
	} else {
		ctx.componentIds.set(id, p);
	}
}

function customId(ctx: Ctx, c: Json, path: string, docs: string, required: boolean): void {
	const id = field(ctx, c, "custom_id", path, "string", docs, required);
	if (id === undefined) return;
	const p = key(path, "custom_id");
	checkLength(ctx, id, p, "CUSTOM_ID_LENGTH", "custom_id", 100, 1);
	const first = ctx.customIds.get(id);
	if (first !== undefined) {
		report(
			ctx,
			"DUPLICATE_CUSTOM_ID",
			p,
			`custom_id "${id}" is already used at ${first}.`,
			"Give this component a unique custom_id, e.g. append a suffix.",
		);
	} else {
		ctx.customIds.set(id, p);
	}
}

function children(
	ctx: Ctx,
	c: Json,
	path: string,
	k: string,
	docs: string,
	placement: Placement,
): unknown[] | undefined {
	const list = field(ctx, c, k, path, "array", docs, true);
	if (list) validateComponentList(ctx, list, key(path, k), placement);
	return list;
}

function actionRow(ctx: Ctx, c: Json, path: string, modal: boolean): void {
	if (modal) {
		report(
			ctx,
			"ACTION_ROW_IN_MODAL_DEPRECATED",
			path,
			"Action rows in modals are deprecated.",
			"Replace the Action Row with a Label (type 18) whose component is the text input; move the text input's label to the Label.",
		);
	}
	const list = children(ctx, c, path, "components", R(112), modal ? "modalActionRow" : "actionRow");
	if (!list) return;
	const p = key(path, "components");
	if (list.length === 0) {
		report(
			ctx,
			"ACTION_ROW_EMPTY",
			p,
			"Action row has no components.",
			"Add a button or select to the action row, or remove the row.",
		);
		return;
	}
	if (modal) return;
	const types = list.map((x) => (isObject(x) && isInt(x.type) ? x.type : -1));
	const selects = types.filter((t) => SELECTS.has(t)).length;
	if (selects > 0 && list.length > 1) {
		report(
			ctx,
			"ACTION_ROW_SELECT_NOT_ALONE",
			p,
			`Action row mixes a select menu with ${list.length - 1} other component(s).`,
			"Move the select menu into its own Action Row.",
			{ limit: 1, actual: list.length },
		);
		return;
	}
	const buttons = types.filter((t) => t === T.BUTTON || t === T.OVERFLOW_MENU).length;
	if (buttons > 5) {
		report(
			ctx,
			"ACTION_ROW_TOO_MANY_BUTTONS",
			p,
			`Action row has ${buttons} buttons/overflow menus; the limit is 5.`,
			"Move the extra buttons into another Action Row.",
			{ limit: 5, actual: buttons },
		);
	}
}

function linkUrl(
	ctx: Ctx,
	url: string,
	path: string,
	code: "BUTTON_URL_INVALID" | "MENU_ITEM_URL_INVALID",
): void {
	if (/^discord:\/\//i.test(url) || isWebUrl(url)) return;
	report(
		ctx,
		code,
		key(path, "url"),
		`url "${url.slice(0, 80)}" is not a valid http(s) or discord:// URL.`,
		"Use a full https:// URL with a real host, such as https://example.com/page.",
	);
}

const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u;
const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" });

/** Exactly one Unicode emoji, with any skin tone, joiner or variation selector it carries. */
const isUnicodeEmoji = (name: unknown): boolean =>
	typeof name === "string" &&
	EMOJI.test(name) &&
	graphemes.segment(name)[Symbol.iterator]().next().value?.segment === name;

const isSnowflake = (id: unknown): boolean =>
	typeof id === "string" ? /^\d+$/.test(id) : isInt(id) && id >= 0;

/** A partial emoji: a custom emoji id, or a Unicode emoji as the name. */
function emoji(ctx: Ctx, c: Json, path: string, docs: string): void {
	const e = field(ctx, c, "emoji", path, "object", docs);
	if (!e) return;
	const hasId = e.id !== undefined && e.id !== null;
	if (hasId ? isSnowflake(e.id) : isUnicodeEmoji(e.name)) return;
	report(
		ctx,
		"EMOJI_INVALID",
		key(path, "emoji"),
		hasId
			? `Emoji id ${JSON.stringify(e.id)} is not a snowflake.`
			: `Emoji has no id and its name ${JSON.stringify(e.name)} is not one Unicode emoji.`,
		'Use { "name": "🔥" } for a Unicode emoji, or { "id": "<emoji id>", "name": "..." } for a custom one.',
		{ docs },
	);
}

function button(ctx: Ctx, c: Json, path: string): void {
	const style = field(ctx, c, "style", path, "integer", R(179), true);
	const label = field(ctx, c, "label", path, "string", R(180));
	checkText(ctx, label, key(path, "label"), "BUTTON_LABEL_TOO_LONG", "Button label", 80);
	const url = field(ctx, c, "url", path, "string", R(184));
	checkLength(ctx, url, key(path, "url"), "BUTTON_URL_TOO_LONG", "Button url", 512);
	field(ctx, c, "sku_id", path, "string", R(183));
	emoji(ctx, c, path, R(181));
	field(ctx, c, "disabled", path, "boolean", R(185));
	const has = (k: string): boolean => c[k] !== undefined && c[k] !== null;
	if (style === undefined) return;
	if (style < 1 || style > 6) {
		report(
			ctx,
			"BUTTON_STYLE_INVALID",
			key(path, "style"),
			`Button style ${style} is not a valid button style.`,
			"Use style 1 (Primary), 2 (Secondary), 3 (Success), 4 (Danger), 5 (Link) or 6 (Premium).",
			{ actual: style },
		);
		return;
	}
	if (style !== 6 && !label?.trim() && !has("emoji")) {
		report(
			ctx,
			"BUTTON_BLANK",
			key(path, "label"),
			"Button has neither a label nor an emoji.",
			"Add a label of 1-80 characters or an emoji.",
		);
	}
	if (style === 5) {
		if (url) linkUrl(ctx, url, path, "BUTTON_URL_INVALID");
		if (!has("url") || url === "") {
			report(
				ctx,
				"BUTTON_LINK_REQUIRES_URL",
				key(path, "url"),
				"Link button has no url.",
				"Add a url to the link button.",
			);
		}
		if (has("custom_id")) {
			report(
				ctx,
				"BUTTON_LINK_FORBIDS_CUSTOM_ID",
				key(path, "custom_id"),
				"Link button has a custom_id.",
				"Remove custom_id from the link button; link buttons do not send interactions.",
			);
		}
		if (has("sku_id")) {
			report(
				ctx,
				"BUTTON_SKU_ONLY_PREMIUM",
				key(path, "sku_id"),
				"Link button has a sku_id.",
				"Remove sku_id, or change style to 6 (Premium).",
			);
		}
		return;
	}
	if (style === 6) {
		if (!has("sku_id")) {
			report(
				ctx,
				"BUTTON_PREMIUM_REQUIRES_SKU",
				key(path, "sku_id"),
				"Premium button has no sku_id.",
				"Add the sku_id of the SKU to sell.",
			);
		}
		for (const k of ["custom_id", "label", "url", "emoji"]) {
			if (has(k)) {
				report(
					ctx,
					"BUTTON_PREMIUM_FORBIDDEN_FIELD",
					key(path, k),
					`Premium button has a ${k}.`,
					`Remove ${k}; premium buttons render the SKU name and price automatically.`,
				);
			}
		}
		return;
	}
	if (url !== undefined) {
		report(
			ctx,
			"BUTTON_FORBIDS_URL_OR_SKU",
			key(path, "url"),
			`Button with style ${style} has a url.`,
			"Remove url, or change style to 5 (Link) and drop custom_id.",
		);
	}
	if (has("sku_id")) {
		report(
			ctx,
			"BUTTON_FORBIDS_URL_OR_SKU",
			key(path, "sku_id"),
			`Button with style ${style} has a sku_id.`,
			"Remove sku_id, or change style to 6 (Premium).",
		);
	}
	if (!has("custom_id")) {
		report(
			ctx,
			"BUTTON_REQUIRES_CUSTOM_ID",
			key(path, "custom_id"),
			`Button with style ${style} has no custom_id.`,
			"Add a unique custom_id (1-100 characters).",
		);
		return;
	}
	customId(ctx, c, path, R(182), false);
}

const SELECT_CUSTOM_ID_LINE: Record<number, number> = { 3: 305, 5: 616, 6: 865, 7: 1085, 8: 1321 };
const SELECT_DEFAULT_TYPES: Record<number, string[]> = {
	5: ["user"],
	6: ["role"],
	7: ["user", "role"],
	8: ["channel"],
};

/** min/max_values checks shared by selects, file uploads and checkbox groups. */
function minMax(
	ctx: Ctx,
	c: Json,
	path: string,
	modal: boolean,
	opts: {
		minLine: number;
		maxLine: number;
		requiredLine: number;
		minCode:
			| "SELECT_MIN_VALUES_OUT_OF_RANGE"
			| "FILE_UPLOAD_MIN_VALUES_OUT_OF_RANGE"
			| "CHECKBOX_GROUP_MIN_VALUES_OUT_OF_RANGE";
		maxCode:
			| "SELECT_MAX_VALUES_OUT_OF_RANGE"
			| "FILE_UPLOAD_MAX_VALUES_OUT_OF_RANGE"
			| "CHECKBOX_GROUP_MAX_VALUES_OUT_OF_RANGE";
		cap: number;
		maxMin?: number;
		defaultMax: number;
	},
): { min: number; max: number } {
	const min = field(ctx, c, "min_values", path, "integer", R(opts.minLine));
	const max = field(ctx, c, "max_values", path, "integer", R(opts.maxLine));
	checkRange(ctx, min, key(path, "min_values"), opts.minCode, "min_values", 0, opts.cap);
	if (opts.maxMin !== undefined) {
		checkRange(
			ctx,
			max,
			key(path, "max_values"),
			opts.maxCode,
			"max_values",
			opts.maxMin,
			opts.cap,
		);
	} else {
		checkMax(ctx, max, key(path, "max_values"), opts.maxCode, "max_values", opts.cap);
	}
	const effMin = min ?? 1;
	const effMax = max ?? opts.defaultMax;
	if (effMin > effMax) {
		report(
			ctx,
			"MIN_VALUES_GREATER_THAN_MAX",
			key(path, min !== undefined ? "min_values" : "max_values"),
			`min_values (${effMin}${min === undefined ? ", default" : ""}) is greater than max_values (${effMax}${max === undefined ? ", default" : ""}).`,
			`Lower min_values to ${effMax} or raise max_values to ${effMin}.`,
			{ limit: effMax, actual: effMin },
		);
	}
	if (modal) {
		const required = field(ctx, c, "required", path, "boolean", R(opts.requiredLine));
		if (required !== false && min === 0) {
			report(
				ctx,
				"REQUIRED_MIN_VALUES_ZERO",
				key(path, "min_values"),
				"min_values is 0 but the component is required (required defaults to true).",
				"Set required: false, or set min_values to at least 1.",
				{ docs: R(opts.requiredLine), limit: 1, actual: 0 },
			);
		}
	}
	return { min: effMin, max: effMax };
}

function select(ctx: Ctx, c: Json, path: string, type: number, modal: boolean): void {
	customId(ctx, c, path, R(SELECT_CUSTOM_ID_LINE[type] ?? 305), true);
	const placeholder = field(ctx, c, "placeholder", path, "string", R(307));
	checkText(
		ctx,
		placeholder,
		key(path, "placeholder"),
		"SELECT_PLACEHOLDER_TOO_LONG",
		"placeholder",
		150,
	);
	const { min, max } = minMax(ctx, c, path, modal, {
		minLine: 308,
		maxLine: 309,
		requiredLine: 313,
		minCode: "SELECT_MIN_VALUES_OUT_OF_RANGE",
		maxCode: "SELECT_MAX_VALUES_OUT_OF_RANGE",
		cap: 25,
		defaultMax: 1,
	});
	const disabled = field(ctx, c, "disabled", path, "boolean", R(311));
	if (modal && disabled === true) {
		report(
			ctx,
			"DISABLED_IN_MODAL",
			key(path, "disabled"),
			"Select menu is disabled inside a modal.",
			"Remove disabled from the select; modals cannot contain disabled components.",
		);
	}
	if (type === T.STRING_SELECT) {
		const options = field(ctx, c, "options", path, "array", R(306), true);
		if (!options) return;
		const op = key(path, "options");
		checkCount(ctx, options, op, "STRING_SELECT_TOO_MANY_OPTIONS", "options", 0, 25);
		if (options.length === 0) {
			report(
				ctx,
				"STRING_SELECT_NO_OPTIONS",
				op,
				"String select has no options.",
				"Add at least one option.",
			);
		}
		let defaults = 0;
		const seen = new Map<string, number>();
		options.forEach((o, i) => {
			// Discord trims option values before comparing them; case still matters.
			const value = isObject(o) && typeof o.value === "string" ? o.value.trim() : "";
			const first = seen.get(value);
			if (first !== undefined) {
				report(
					ctx,
					"STRING_SELECT_DUPLICATE_VALUE",
					key(idx(op, i), "value"),
					`Option value "${value.slice(0, 80)}" is already used by options[${first}].`,
					"Give every option in the select its own value.",
				);
			} else if (value !== "") {
				seen.set(value, i);
			}
			if (
				optionEntry(ctx, o, idx(op, i), "SELECT", {
					value: 325,
					label: 324,
					description: 326,
					default: 328,
				})
			) {
				defaults++;
			}
		});
		if (c.max_values !== undefined && options.length > 0 && max > options.length) {
			report(
				ctx,
				"STRING_SELECT_MAX_EXCEEDS_OPTIONS",
				key(path, "max_values"),
				`max_values is ${max} but there are only ${options.length} options.`,
				`Set max_values to ${options.length} or less.`,
				{ limit: options.length, actual: max },
			);
		}
		if (defaults > max) {
			report(
				ctx,
				"STRING_SELECT_TOO_MANY_DEFAULTS",
				op,
				`${defaults} options are marked default but max_values is ${max}.`,
				`Mark at most ${max} option(s) as default, or raise max_values.`,
				{ limit: max, actual: defaults },
			);
		}
		return;
	}
	if (type === T.CHANNEL_SELECT) field(ctx, c, "channel_types", path, "array", R(1322));
	const defaults = field(ctx, c, "default_values", path, "array", R(618));
	if (!defaults) return;
	const dp = key(path, "default_values");
	const expected = SELECT_DEFAULT_TYPES[type] ?? [];
	defaults.forEach((d, i) => {
		const p = idx(dp, i);
		if (!isObject(d)) {
			report(
				ctx,
				"INVALID_TYPE",
				p,
				"Default value must be an object.",
				'Use { "id": "<snowflake>", "type": "user" }.',
				{ docs: R(633) },
			);
			return;
		}
		field(ctx, d, "id", p, "string", R(635), true);
		const t = field(ctx, d, "type", p, "string", R(636), true);
		if (t === undefined) return;
		if (!["user", "role", "channel"].includes(t)) {
			report(
				ctx,
				"SELECT_DEFAULT_VALUE_TYPE_INVALID",
				key(p, "type"),
				`Default value type "${t}" is not "user", "role" or "channel".`,
				`Set type to "${expected[0]}".`,
			);
		} else if (!expected.includes(t)) {
			report(
				ctx,
				"SELECT_DEFAULT_VALUE_TYPE_MISMATCH",
				key(p, "type"),
				`Default value type "${t}" does not match a ${typeName(type)}.`,
				`Use a default value of type ${expected.map((e) => `"${e}"`).join(" or ")}.`,
			);
		}
	});
	const n = defaults.length;
	if (n > 0 && (n < min || n > max)) {
		report(
			ctx,
			"SELECT_DEFAULT_VALUES_COUNT",
			dp,
			`default_values has ${n} entries; it must be between min_values (${min}) and max_values (${max}).`,
			n > max
				? `Remove default values down to ${max}, or raise max_values to ${n}.`
				: `Add default values up to ${min}, or lower min_values to ${n}.`,
			{ limit: n > max ? max : min, actual: n },
		);
	}
}

type OptionPrefix = "SELECT" | "RADIO" | "CHECKBOX";

/** Validates one option object; returns true when it is marked default. */
function optionEntry(
	ctx: Ctx,
	o: unknown,
	p: string,
	prefix: OptionPrefix,
	lines: { value: number; label: number; description: number; default: number },
): boolean {
	if (!isObject(o)) {
		report(
			ctx,
			"INVALID_TYPE",
			p,
			"Option must be an object.",
			'Use { "label": "...", "value": "..." }.',
			{ docs: R(lines.label) },
		);
		return false;
	}
	const label = field(ctx, o, "label", p, "string", R(lines.label), true);
	checkText(ctx, label, key(p, "label"), `${prefix}_OPTION_LABEL_TOO_LONG`, "Option label", 100);
	const value = field(ctx, o, "value", p, "string", R(lines.value), true);
	checkText(ctx, value, key(p, "value"), `${prefix}_OPTION_VALUE_TOO_LONG`, "Option value", 100);
	const description = field(ctx, o, "description", p, "string", R(lines.description));
	checkText(
		ctx,
		description,
		key(p, "description"),
		`${prefix}_OPTION_DESCRIPTION_TOO_LONG`,
		"Option description",
		100,
	);
	if (prefix === "SELECT") {
		for (const [k, v] of [
			["label", label],
			["value", value],
		] as const) {
			if (v !== undefined && v.trim() === "") {
				report(
					ctx,
					"SELECT_OPTION_BLANK",
					key(p, k),
					`Option ${k} is blank.`,
					`Give the option a ${k} of 1-100 characters.`,
				);
			}
		}
		emoji(ctx, o, p, R(327));
	}
	return field(ctx, o, "default", p, "boolean", R(lines.default)) === true;
}

function textInput(ctx: Ctx, c: Json, path: string, placement: Placement): void {
	customId(ctx, c, path, R(506), true);
	const style = field(ctx, c, "style", path, "integer", R(507), true);
	if (style !== undefined && style !== 1 && style !== 2) {
		report(
			ctx,
			"TEXT_INPUT_STYLE_INVALID",
			key(path, "style"),
			`Text input style ${style} is not valid.`,
			"Use style 1 (Short) or 2 (Paragraph).",
			{ actual: style },
		);
	}
	const label = field(ctx, c, "label", path, "string", R(515));
	if (label !== undefined && placement === "label") {
		report(
			ctx,
			"TEXT_INPUT_LABEL_DEPRECATED",
			key(path, "label"),
			"Text input inside a Label still sets its own label.",
			"Remove label from the text input; the wrapping Label's label is shown instead.",
		);
	}
	const min = field(ctx, c, "min_length", path, "integer", R(508));
	checkRange(
		ctx,
		min,
		key(path, "min_length"),
		"TEXT_INPUT_MIN_LENGTH_OUT_OF_RANGE",
		"min_length",
		0,
		4000,
	);
	const max = field(ctx, c, "max_length", path, "integer", R(509));
	checkRange(
		ctx,
		max,
		key(path, "max_length"),
		"TEXT_INPUT_MAX_LENGTH_OUT_OF_RANGE",
		"max_length",
		1,
		4000,
	);
	if (min !== undefined && max !== undefined && min > max) {
		report(
			ctx,
			"TEXT_INPUT_MIN_GREATER_THAN_MAX",
			key(path, "min_length"),
			`min_length (${min}) is greater than max_length (${max}).`,
			`Lower min_length to ${max} or raise max_length to ${min}.`,
			{ limit: max, actual: min },
		);
	}
	field(ctx, c, "required", path, "boolean", R(510));
	const value = field(ctx, c, "value", path, "string", R(511));
	checkLength(
		ctx,
		value,
		key(path, "value"),
		"TEXT_INPUT_VALUE_TOO_LONG",
		"Text input value",
		4000,
	);
	const placeholder = field(ctx, c, "placeholder", path, "string", R(512));
	checkLength(
		ctx,
		placeholder,
		key(path, "placeholder"),
		"TEXT_INPUT_PLACEHOLDER_TOO_LONG",
		"Text input placeholder",
		100,
	);
}

function section(ctx: Ctx, c: Json, path: string): void {
	const list = children(ctx, c, path, "components", R(1514), "sectionComponents");
	checkCount(
		ctx,
		list,
		key(path, "components"),
		"SECTION_COMPONENTS_COUNT",
		"Section components",
		1,
		3,
	);
	const accessory = c.accessory;
	if (accessory === undefined || accessory === null) {
		report(
			ctx,
			"SECTION_ACCESSORY_MISSING",
			key(path, "accessory"),
			"Section has no accessory.",
			"Add an accessory (a Button, Thumbnail or Overflow Menu), or replace the Section with plain Text Display components.",
		);
		return;
	}
	validateComponent(ctx, accessory, key(path, "accessory"), "sectionAccessory");
}

function textDisplay(ctx: Ctx, c: Json, path: string): void {
	const content = field(ctx, c, "content", path, "string", R(1599), true);
	if (content === undefined) return;
	const text = content.trim();
	ctx.textDisplayChars += text.length;
	if (text === "") {
		report(
			ctx,
			"TEXT_DISPLAY_EMPTY",
			key(path, "content"),
			"Text display content is blank.",
			"Add text, or remove the component.",
		);
	}
	checkText(
		ctx,
		content,
		key(path, "content"),
		"TEXT_DISPLAY_TOO_LONG",
		"Text display content",
		4000,
	);
}

function media(ctx: Ctx, c: Json, path: string, k: string, docs: string): string | undefined {
	const m = field(ctx, c, k, path, "object", docs, true);
	if (!m) return undefined;
	const p = key(path, k);
	const url = field(ctx, m, "url", p, "string", R(2902), true)?.trim();
	if (url === undefined) return undefined;
	checkLength(ctx, url, key(p, "url"), "URL_TOO_LONG", "url", 2048);
	if (
		k === "media" &&
		!url.startsWith("attachment://") &&
		!isWebUrl(url, ["http", "https", "ftp"])
	) {
		report(
			ctx,
			"MEDIA_URL_INVALID",
			key(p, "url"),
			`Media url "${url.slice(0, 80)}" is not a valid URL.`,
			"Use a full https:// URL, or attachment://<filename> for an uploaded file.",
		);
	}
	return url;
}

function thumbnail(ctx: Ctx, c: Json, path: string): void {
	media(ctx, c, path, "media", R(1691));
	const d = field(ctx, c, "description", path, "string", R(1692));
	checkLength(
		ctx,
		d,
		key(path, "description"),
		"THUMBNAIL_DESCRIPTION_TOO_LONG",
		"Thumbnail description",
		1024,
	);
	field(ctx, c, "spoiler", path, "boolean", R(1693));
	const size = field(ctx, c, "size", path, "integer", R(1694));
	checkRange(ctx, size, key(path, "size"), "THUMBNAIL_SIZE_INVALID", "Thumbnail size", 0, 4);
}

function mediaGallery(ctx: Ctx, c: Json, path: string): void {
	const items = field(ctx, c, "items", path, "array", R(1771), true);
	if (!items) return;
	const ip = key(path, "items");
	checkCount(ctx, items, ip, "MEDIA_GALLERY_ITEMS_COUNT", "Media gallery items", 1, 10);
	items.forEach((item, i) => {
		const p = idx(ip, i);
		if (!isObject(item)) {
			report(
				ctx,
				"INVALID_TYPE",
				p,
				"Media gallery item must be an object.",
				'Use { "media": { "url": "..." } }.',
				{ docs: R(1774) },
			);
			return;
		}
		media(ctx, item, p, "media", R(1778));
		const d = field(ctx, item, "description", p, "string", R(1779));
		checkLength(
			ctx,
			d,
			key(p, "description"),
			"MEDIA_GALLERY_DESCRIPTION_TOO_LONG",
			"Media gallery item description",
			1024,
		);
		field(ctx, item, "spoiler", p, "boolean", R(1780));
	});
}

function file(ctx: Ctx, c: Json, path: string): void {
	const url = media(ctx, c, path, "file", R(1842));
	if (url !== undefined && !url.startsWith("attachment://")) {
		report(
			ctx,
			"FILE_URL_NOT_ATTACHMENT",
			key(key(path, "file"), "url"),
			`File component url "${url.slice(0, 80)}" is not an attachment:// reference.`,
			"Upload the file with the message and set url to attachment://<filename>; use a Media Gallery for external URLs.",
		);
	}
	field(ctx, c, "spoiler", path, "boolean", R(1843));
}

function separator(ctx: Ctx, c: Json, path: string): void {
	field(ctx, c, "divider", path, "boolean", R(1904));
	const spacing = field(ctx, c, "spacing", path, "integer", R(1905));
	if (spacing !== undefined && spacing !== 1 && spacing !== 2) {
		report(
			ctx,
			"SEPARATOR_SPACING_INVALID",
			key(path, "spacing"),
			`Separator spacing ${spacing} is not valid.`,
			"Use spacing 1 (small) or 2 (large).",
			{ actual: spacing },
		);
	}
}

function container(ctx: Ctx, c: Json, path: string): void {
	const list = children(ctx, c, path, "components", R(1953), "container");
	if (list && list.length === 0) {
		report(
			ctx,
			"CONTAINER_EMPTY",
			key(path, "components"),
			"Container has no components.",
			"Add components to the Container or remove it.",
		);
	}
	const color = field(ctx, c, "accent_color", path, "integer", R(1954));
	checkRange(
		ctx,
		color,
		key(path, "accent_color"),
		"CONTAINER_ACCENT_COLOR_OUT_OF_RANGE",
		"accent_color",
		0,
		0xffffff,
	);
	field(ctx, c, "spoiler", path, "boolean", R(1955));
}

function collapsible(ctx: Ctx, c: Json, path: string): void {
	const items = field(ctx, c, "items", path, "array", R(2052), true);
	if (!items) return;
	const ip = key(path, "items");
	checkCount(ctx, items, ip, "COLLAPSIBLE_ITEMS_COUNT", "Collapsible items", 1, 10);
	items.forEach((item, i) => {
		const p = idx(ip, i);
		if (!isObject(item)) {
			report(
				ctx,
				"INVALID_TYPE",
				p,
				"Collapsible item must be an object.",
				'Use { "label": "...", "components": [...] }.',
				{ docs: R(2055) },
			);
			return;
		}
		const l = field(ctx, item, "label", p, "string", R(2059), true);
		checkText(
			ctx,
			l,
			key(p, "label"),
			"COLLAPSIBLE_ITEM_LABEL_LENGTH",
			"Collapsible item label",
			100,
			1,
		);
		const d = field(ctx, item, "description", p, "string", R(2060));
		checkText(
			ctx,
			d,
			key(p, "description"),
			"COLLAPSIBLE_ITEM_DESCRIPTION_LENGTH",
			"Collapsible item description",
			100,
			1,
		);
		field(ctx, item, "expanded", p, "boolean", R(2061));
		const list = children(ctx, item, p, "components", R(2062), "collapsibleItem");
		if (list && list.length === 0) {
			report(
				ctx,
				"COLLAPSIBLE_ITEM_COMPONENTS_EMPTY",
				key(p, "components"),
				"Collapsible item has no components.",
				"Add at least one component to the item, or remove the item.",
				{ limit: 1, actual: 0 },
			);
		}
	});
}

function overflowMenu(ctx: Ctx, c: Json, path: string): void {
	const groups = field(ctx, c, "groups", path, "array", R(2640), true);
	if (!groups) return;
	const gp = key(path, "groups");
	checkCount(ctx, groups, gp, "OVERFLOW_MENU_GROUPS_COUNT", "Overflow menu groups", 1, 8);
	let total = 0;
	groups.forEach((g, i) => {
		const p = idx(gp, i);
		if (!isObject(g)) {
			report(
				ctx,
				"INVALID_TYPE",
				p,
				"Overflow menu group must be an object.",
				'Use { "components": [...] }.',
				{ docs: R(2645) },
			);
			return;
		}
		const l = field(ctx, g, "label", p, "string", R(2647));
		checkText(
			ctx,
			l,
			key(p, "label"),
			"OVERFLOW_MENU_GROUP_LABEL_LENGTH",
			"Overflow menu group label",
			80,
			1,
		);
		const list = children(ctx, g, p, "components", R(2648), "overflowGroup");
		checkCount(
			ctx,
			list,
			key(p, "components"),
			"OVERFLOW_MENU_GROUP_ITEMS_COUNT",
			"Overflow menu group items",
			1,
			8,
		);
		total += list?.length ?? 0;
	});
	if (total > 8) {
		report(
			ctx,
			"OVERFLOW_MENU_TOO_MANY_ITEMS",
			gp,
			`Overflow menu has ${total} items across its groups; the limit is 8.`,
			`Remove ${total - 8} menu item(s) or move them into another Overflow Menu.`,
			{ limit: 8, actual: total },
		);
	}
}

function menuItem(ctx: Ctx, c: Json, path: string): void {
	const label = field(ctx, c, "label", path, "string", R(2733), true);
	checkText(ctx, label, key(path, "label"), "MENU_ITEM_LABEL_LENGTH", "Menu item label", 80, 1);
	const style = field(ctx, c, "style", path, "integer", R(2734));
	if (style !== undefined && (style < 1 || style > 3)) {
		report(
			ctx,
			"MENU_ITEM_STYLE_INVALID",
			key(path, "style"),
			`Menu action item style ${style} is not valid.`,
			"Use style 1 (Default), 2 (Danger) or 3 (Link).",
			{ actual: style },
		);
		return;
	}
	const d = field(ctx, c, "description", path, "string", R(2735));
	checkText(
		ctx,
		d,
		key(path, "description"),
		"MENU_ITEM_DESCRIPTION_LENGTH",
		"Menu item description",
		100,
		1,
	);
	const url = field(ctx, c, "url", path, "string", R(2736));
	checkLength(ctx, url, key(path, "url"), "MENU_ITEM_URL_TOO_LONG", "Menu item url", 512);
	emoji(ctx, c, path, R(2737));
	field(ctx, c, "disabled", path, "boolean", R(2738));
	const hasId = c.custom_id !== undefined && c.custom_id !== null;
	if (style === 3) {
		if (url) linkUrl(ctx, url, path, "MENU_ITEM_URL_INVALID");
		if (url === undefined || url === "") {
			report(
				ctx,
				"MENU_ITEM_LINK_REQUIRES_URL",
				key(path, "url"),
				"Link menu item has no url.",
				"Add a url to the link menu item.",
			);
		}
		if (hasId) {
			report(
				ctx,
				"MENU_ITEM_LINK_FORBIDS_CUSTOM_ID",
				key(path, "custom_id"),
				"Link menu item has a custom_id.",
				"Remove custom_id from the link menu item.",
			);
		}
		return;
	}
	if (url !== undefined) {
		report(
			ctx,
			"MENU_ITEM_FORBIDS_URL",
			key(path, "url"),
			"Non-link menu item has a url.",
			"Remove url, or set style to 3 (Link) and drop custom_id.",
		);
	}
	if (!hasId) {
		report(
			ctx,
			"MENU_ITEM_REQUIRES_CUSTOM_ID",
			key(path, "custom_id"),
			"Non-link menu item has no custom_id.",
			"Add a unique custom_id (1-100 characters).",
		);
		return;
	}
	customId(ctx, c, path, R(2732), false);
}

function labelComponent(ctx: Ctx, c: Json, path: string): void {
	const text = field(ctx, c, "label", path, "string", R(2141), true);
	checkLength(ctx, text, key(path, "label"), "LABEL_TEXT_TOO_LONG", "Label label", 45);
	const d = field(ctx, c, "description", path, "string", R(2142));
	checkLength(
		ctx,
		d,
		key(path, "description"),
		"LABEL_DESCRIPTION_TOO_LONG",
		"Label description",
		100,
	);
	const child = field(ctx, c, "component", path, "object", R(2143), true);
	if (child) validateComponent(ctx, child, key(path, "component"), "label");
}

const FILE_TYPE = /^(image|video|audio|\.[^.\s]+)$/;

function fileUpload(ctx: Ctx, c: Json, path: string): void {
	customId(ctx, c, path, R(2235), true);
	minMax(ctx, c, path, true, {
		minLine: 2236,
		maxLine: 2237,
		requiredLine: 2241,
		minCode: "FILE_UPLOAD_MIN_VALUES_OUT_OF_RANGE",
		maxCode: "FILE_UPLOAD_MAX_VALUES_OUT_OF_RANGE",
		cap: 10,
		defaultMax: 1,
	});
	const types = field(ctx, c, "file_types", path, "array", R(2239));
	if (!types) return;
	const tp = key(path, "file_types");
	checkCount(ctx, types, tp, "FILE_UPLOAD_TOO_MANY_FILE_TYPES", "file_types", 0, 10);
	types.forEach((t, i) => {
		if (typeof t !== "string" || !FILE_TYPE.test(t)) {
			report(
				ctx,
				"FILE_UPLOAD_FILE_TYPE_INVALID",
				idx(tp, i),
				`file_types entry ${JSON.stringify(t)} is not a valid file type filter.`,
				'Use "image", "video", "audio" or a dot-prefixed extension such as ".pdf".',
			);
		}
	});
}

function radioGroup(ctx: Ctx, c: Json, path: string): void {
	customId(ctx, c, path, R(2351), true);
	field(ctx, c, "required", path, "boolean", R(2353));
	const options = field(ctx, c, "options", path, "array", R(2352), true);
	if (!options) return;
	const op = key(path, "options");
	checkCount(ctx, options, op, "RADIO_GROUP_OPTIONS_COUNT", "Radio group options", 2, 10);
	let defaults = 0;
	options.forEach((o, i) => {
		if (
			optionEntry(ctx, o, idx(op, i), "RADIO", {
				value: 2359,
				label: 2360,
				description: 2361,
				default: 2362,
			})
		)
			defaults++;
	});
	if (defaults > 1) {
		report(
			ctx,
			"RADIO_GROUP_MULTIPLE_DEFAULTS",
			op,
			`${defaults} radio options are marked default.`,
			"Mark at most one radio option as default.",
			{ limit: 1, actual: defaults },
		);
	}
}

function checkboxGroup(ctx: Ctx, c: Json, path: string): void {
	customId(ctx, c, path, R(2446), true);
	const options = field(ctx, c, "options", path, "array", R(2447), true);
	const op = key(path, "options");
	checkCount(ctx, options, op, "CHECKBOX_GROUP_OPTIONS_COUNT", "Checkbox group options", 1, 10);
	options?.forEach((o, i) =>
		optionEntry(ctx, o, idx(op, i), "CHECKBOX", {
			value: 2458,
			label: 2459,
			description: 2460,
			default: 2461,
		}),
	);
	minMax(ctx, c, path, true, {
		minLine: 2448,
		maxLine: 2449,
		requiredLine: 2452,
		minCode: "CHECKBOX_GROUP_MIN_VALUES_OUT_OF_RANGE",
		maxCode: "CHECKBOX_GROUP_MAX_VALUES_OUT_OF_RANGE",
		cap: 10,
		maxMin: 1,
		defaultMax: options?.length ?? 10,
	});
}

function colorPicker(ctx: Ctx, c: Json, path: string): void {
	customId(ctx, c, path, R(2787), true);
	field(ctx, c, "required", path, "boolean", R(2788));
	const d = field(ctx, c, "default", path, "integer", R(2789));
	checkRange(
		ctx,
		d,
		key(path, "default"),
		"COLOR_PICKER_DEFAULT_OUT_OF_RANGE",
		"Color picker default",
		0,
		0xffffff,
	);
}
