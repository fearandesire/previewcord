import type { RuleInfo, Severity } from "./types.js";

// Every docs reference points at discord/discord-api-docs@fe380a03edb90d4ebb3eef592b194566ef17247d.
export const DOCS_COMMIT = "fe380a03edb90d4ebb3eef592b194566ef17247d";

export const R = (line: number): string => `developers/components/reference.mdx#L${line}`;
export const M = (line: number): string => `developers/resources/message.mdx#L${line}`;
export const I = (line: number): string =>
	`developers/interactions/receiving-and-responding.mdx#L${line}`;
export const P = (line: number): string => `developers/resources/poll.mdx#L${line}`;

interface RuleDef {
	severity: Severity;
	docs: string;
	summary: string;
}

const error = (docs: string, summary: string): RuleDef => ({ severity: "error", docs, summary });
// Warnings cover behavior the docs imply but do not state as a limit; docs points at the
// nearest structure row that defines the field.
const warning = (docs: string, summary: string): RuleDef => ({
	severity: "warning",
	docs,
	summary,
});

export const RULE_DEFS = {
	// Generic shape rules. Issues cite the structure row of the specific field.
	PAYLOAD_NOT_OBJECT: error(M(1115), "The payload must be a JSON object."),
	INVALID_TYPE: error(
		M(1117),
		"A known field has the wrong JSON type; docs cites the field's row.",
	),
	MISSING_REQUIRED_FIELD: error(R(73), "A required field is missing; docs cites the field's row."),

	// Message body
	MESSAGE_EMPTY: error(
		M(1135),
		"A message needs content, embeds, sticker_ids, components, files, attachments, poll or shared_client_theme.",
	),
	CONTENT_TOO_LONG: error(M(1119), "content is at most 2000 characters."),
	NONCE_TOO_LONG: error(M(1120), "nonce is at most 25 characters."),
	TOO_MANY_EMBEDS: error(M(1122), "A message has at most 10 embeds."),
	TOO_MANY_STICKERS: error(M(1126), "A message has at most 3 sticker_ids."),
	FLAG_NOT_ALLOWED: error(
		M(1130),
		"Only SUPPRESS_EMBEDS, SUPPRESS_NOTIFICATIONS, IS_VOICE_MESSAGE, IS_COMPONENTS_V2 (and EPHEMERAL for interaction responses) can be sent.",
	),
	COMPONENTS_V2_FORBIDDEN_FIELD: error(
		M(1137),
		"With IS_COMPONENTS_V2 a message cannot carry content, embeds, sticker_ids, poll or shared_client_theme.",
	),
	COMPONENTS_V2_FLAG_REQUIRED: error(
		R(13),
		"Components V2 layout components need flags to include IS_COMPONENTS_V2 (1 << 15 = 32768).",
	),
	TOO_MANY_COMPONENTS: error(
		R(18),
		"A Components V2 message has at most 40 components in total, nested ones included.",
	),
	TOO_MANY_ACTION_ROWS: error(R(2959), "A legacy (non-V2) message has at most 5 action rows."),
	TEXT_DISPLAY_TOTAL_TOO_LONG: error(
		R(1582),
		"All text display content in a message or modal totals at most 4000 characters.",
	),
	ATTACHMENT_DESCRIPTION_TOO_LONG: error(
		M(710),
		"Attachment description is at most 1024 characters.",
	),

	// Allowed mentions
	ALLOWED_MENTIONS_PARSE_INVALID: error(
		M(791),
		'allowed_mentions.parse only accepts "users", "roles" and "everyone".',
	),
	ALLOWED_MENTIONS_PARSE_CONFLICT: error(
		M(848),
		"allowed_mentions.parse cannot include a type that is also listed explicitly (users/roles).",
	),
	ALLOWED_MENTIONS_TOO_MANY_ROLES: error(M(792), "allowed_mentions.roles has at most 100 ids."),
	ALLOWED_MENTIONS_TOO_MANY_USERS: error(M(793), "allowed_mentions.users has at most 100 ids."),

	// Poll
	POLL_QUESTION_TOO_LONG: error(P(75), "Poll question text is at most 300 characters."),
	POLL_TOO_MANY_ANSWERS: error(P(46), "A poll has at most 10 answers."),
	POLL_ANSWER_TOO_LONG: error(P(75), "Poll answer text is at most 55 characters."),
	POLL_DURATION_OUT_OF_RANGE: error(P(47), "Poll duration is at most 32 days (768 hours)."),

	// Embeds
	EMBED_TITLE_TOO_LONG: error(M(637), "Embed title is at most 256 characters."),
	EMBED_DESCRIPTION_TOO_LONG: error(M(638), "Embed description is at most 4096 characters."),
	EMBED_TOO_MANY_FIELDS: error(M(639), "An embed has at most 25 fields."),
	EMBED_FIELD_NAME_TOO_LONG: error(M(640), "Embed field name is at most 256 characters."),
	EMBED_FIELD_VALUE_TOO_LONG: error(M(641), "Embed field value is at most 1024 characters."),
	EMBED_FOOTER_TEXT_TOO_LONG: error(M(642), "Embed footer text is at most 2048 characters."),
	EMBED_AUTHOR_NAME_TOO_LONG: error(M(643), "Embed author name is at most 256 characters."),
	EMBED_TOTAL_TOO_LONG: error(
		M(645),
		"title + description + field names/values + footer text + author name across all embeds total at most 6000 characters.",
	),
	// The API rejects blank field names/values, but the docs only mark the fields as required.
	EMBED_FIELD_NAME_EMPTY: warning(M(624), "Embed field name should not be empty or whitespace."),
	EMBED_FIELD_VALUE_EMPTY: warning(M(625), "Embed field value should not be empty or whitespace."),
	EMBED_TIMESTAMP_INVALID: error(M(501), "Embed timestamp must be an ISO8601 timestamp."),
	// The docs do not state the next two limits; Discord's API returns 400 for both.
	EMBED_COLOR_OUT_OF_RANGE: error(M(502), "Embed color must be an RGB integer 0..16777215."),
	EMBED_URL_SCHEME: error(M(500), "Embed url only supports http(s)."),
	// Also applies to component media urls.
	URL_TOO_LONG: error(M(500), "Embed and media urls are at most 2048 characters."),
	EMBED_IMAGE_URL_SCHEME: error(
		M(575),
		"Embed image/thumbnail url only supports http(s) and attachment://.",
	),
	EMBED_AUTHOR_URL_SCHEME: error(M(606), "Embed author url only supports http(s)."),
	EMBED_AUTHOR_ICON_URL_SCHEME: error(
		M(607),
		"Embed author icon_url only supports http(s) and attachment://.",
	),
	EMBED_FOOTER_ICON_URL_SCHEME: error(
		M(616),
		"Embed footer icon_url only supports http(s) and attachment://.",
	),

	// Discord cannot say which file was meant, so an unmatched reference is a likely mistake in the
	// payload under test rather than a certain rejection: the bot may attach the file when it sends.
	ATTACHMENT_NOT_PROVIDED: warning(
		R(1822),
		"An attachment:// reference should name a file uploaded with the message.",
	),

	// Components: shared
	UNKNOWN_COMPONENT_TYPE: error(R(39), "Component type must be one of the documented types."),
	COMPONENT_NOT_ALLOWED_HERE: error(
		R(41),
		"Component type is not allowed at this position; docs cites the placement rule.",
	),
	COMPONENT_ID_INVALID: error(R(76), "Component id must be a 32-bit integer."),
	DUPLICATE_COMPONENT_ID: error(R(78), "Component id must be unique within the message."),
	CUSTOM_ID_LENGTH: error(R(85), "custom_id is 1-100 characters."),
	DUPLICATE_CUSTOM_ID: error(
		R(85),
		"Components in one message or modal must not share a custom_id.",
	),
	DISABLED_IN_MODAL: error(R(317), "Modals cannot contain disabled components."),

	// Action row
	ACTION_ROW_EMPTY: warning(R(112), "An action row should contain at least one component."),
	ACTION_ROW_TOO_MANY_BUTTONS: error(
		R(119),
		"An action row holds at most 5 buttons and overflow menus combined.",
	),
	ACTION_ROW_SELECT_NOT_ALONE: error(
		R(99),
		"A select menu must be the only component in its action row.",
	),
	ACTION_ROW_IN_MODAL_DEPRECATED: warning(
		R(102),
		"Action rows with text inputs in modals are deprecated; use a Label.",
	),

	// Button
	BUTTON_STYLE_INVALID: error(R(179), "Button style must be 1-6."),
	BUTTON_LABEL_TOO_LONG: error(R(180), "Button label is at most 80 characters."),
	BUTTON_BLANK: error(R(180), "A button needs a label, an emoji or both."),
	BUTTON_URL_INVALID: error(R(184), "Link button url must be a valid http(s) or discord:// URL."),
	EMOJI_INVALID: error(
		R(181),
		"An emoji needs a custom emoji id, or one Unicode emoji as its name.",
	),
	BUTTON_URL_TOO_LONG: error(R(184), "Button url is at most 512 characters."),
	BUTTON_REQUIRES_CUSTOM_ID: error(R(189), "Non-link, non-premium buttons must have a custom_id."),
	BUTTON_FORBIDS_URL_OR_SKU: error(
		R(189),
		"Non-link, non-premium buttons cannot have a url or sku_id.",
	),
	BUTTON_LINK_REQUIRES_URL: error(R(190), "Link buttons (style 5) must have a url."),
	BUTTON_LINK_FORBIDS_CUSTOM_ID: error(R(190), "Link buttons (style 5) cannot have a custom_id."),
	BUTTON_SKU_ONLY_PREMIUM: error(R(183), "sku_id is only available on premium buttons (style 6)."),
	BUTTON_PREMIUM_REQUIRES_SKU: error(R(192), "Premium buttons (style 6) must have a sku_id."),
	BUTTON_PREMIUM_FORBIDDEN_FIELD: error(
		R(192),
		"Premium buttons cannot have custom_id, label, url or emoji.",
	),

	// Selects
	SELECT_PLACEHOLDER_TOO_LONG: error(R(307), "Select placeholder is at most 150 characters."),
	SELECT_MIN_VALUES_OUT_OF_RANGE: error(R(308), "Select min_values is 0-25."),
	SELECT_MAX_VALUES_OUT_OF_RANGE: error(R(309), "Select max_values is at most 25."),
	MIN_VALUES_GREATER_THAN_MAX: error(
		R(309),
		"min_values cannot exceed max_values (both default to 1 when omitted).",
	),
	REQUIRED_MIN_VALUES_ZERO: error(
		R(313),
		"In a modal, min_values must be omitted or at least 1 unless required is false.",
	),
	STRING_SELECT_TOO_MANY_OPTIONS: error(R(306), "A string select has at most 25 options."),
	STRING_SELECT_NO_OPTIONS: warning(R(306), "A string select needs at least one option."),
	STRING_SELECT_MAX_EXCEEDS_OPTIONS: warning(
		R(306),
		"max_values should not exceed the number of options.",
	),
	// Not in the docs; Discord's API returns 400 (COMPONENT_OPTION_VALUE_DUPLICATED).
	STRING_SELECT_DUPLICATE_VALUE: error(
		R(325),
		"Options in one string select must not share a value.",
	),
	STRING_SELECT_TOO_MANY_DEFAULTS: warning(
		R(328),
		"More options are marked default than max_values allows.",
	),
	SELECT_OPTION_BLANK: error(R(324), "Select option label and value must not be blank."),
	SELECT_OPTION_LABEL_TOO_LONG: error(R(324), "Select option label is at most 100 characters."),
	SELECT_OPTION_VALUE_TOO_LONG: error(R(325), "Select option value is at most 100 characters."),
	SELECT_OPTION_DESCRIPTION_TOO_LONG: error(
		R(326),
		"Select option description is at most 100 characters.",
	),
	SELECT_DEFAULT_VALUES_COUNT: error(
		R(618),
		"The number of default_values must be within min_values..max_values.",
	),
	SELECT_DEFAULT_VALUE_TYPE_INVALID: error(
		R(636),
		'default_values[].type must be "user", "role" or "channel".',
	),
	SELECT_DEFAULT_VALUE_TYPE_MISMATCH: warning(
		R(636),
		"default_values[].type should match the select kind (user/role/mentionable/channel).",
	),

	// Text input
	TEXT_INPUT_STYLE_INVALID: error(R(507), "Text input style must be 1 (short) or 2 (paragraph)."),
	TEXT_INPUT_MIN_LENGTH_OUT_OF_RANGE: error(R(508), "Text input min_length is 0-4000."),
	TEXT_INPUT_MAX_LENGTH_OUT_OF_RANGE: error(R(509), "Text input max_length is 1-4000."),
	TEXT_INPUT_MIN_GREATER_THAN_MAX: error(R(509), "Text input min_length cannot exceed max_length."),
	TEXT_INPUT_VALUE_TOO_LONG: error(R(511), "Text input value is at most 4000 characters."),
	TEXT_INPUT_PLACEHOLDER_TOO_LONG: error(
		R(512),
		"Text input placeholder is at most 100 characters.",
	),
	TEXT_INPUT_LABEL_DEPRECATED: warning(
		R(515),
		"Text input label is deprecated; put the text on the wrapping Label component.",
	),

	// Components V2 content/layout
	SECTION_COMPONENTS_COUNT: error(R(1514), "A section has 1-3 child components."),
	SECTION_ACCESSORY_MISSING: error(
		R(1515),
		"A section needs an accessory (button, thumbnail or overflow menu).",
	),
	TEXT_DISPLAY_TOO_LONG: error(R(1599), "Text display content is at most 4000 characters."),
	TEXT_DISPLAY_EMPTY: error(R(1599), "Text display content must not be blank."),
	MEDIA_URL_INVALID: error(
		R(2902),
		"Thumbnail and media gallery urls must be a valid URL or attachment://<filename>.",
	),
	THUMBNAIL_DESCRIPTION_TOO_LONG: error(
		R(1692),
		"Thumbnail description is at most 1024 characters.",
	),
	THUMBNAIL_SIZE_INVALID: error(R(1694), "Thumbnail size must be 0-4."),
	MEDIA_GALLERY_ITEMS_COUNT: error(R(1771), "A media gallery has 1-10 items."),
	MEDIA_GALLERY_DESCRIPTION_TOO_LONG: error(
		R(1779),
		"Media gallery item description is at most 1024 characters.",
	),
	FILE_URL_NOT_ATTACHMENT: error(R(1842), "File component url must use attachment://<filename>."),
	SEPARATOR_SPACING_INVALID: error(R(1905), "Separator spacing must be 1 or 2."),
	CONTAINER_ACCENT_COLOR_OUT_OF_RANGE: error(
		R(1954),
		"Container accent_color is 0x000000-0xFFFFFF.",
	),
	CONTAINER_EMPTY: warning(R(1953), "A container should contain at least one component."),
	COLLAPSIBLE_ITEMS_COUNT: error(R(2052), "A collapsible has 1-10 items."),
	COLLAPSIBLE_ITEM_LABEL_LENGTH: error(R(2059), "Collapsible item label is 1-100 characters."),
	COLLAPSIBLE_ITEM_DESCRIPTION_LENGTH: error(
		R(2060),
		"Collapsible item description is 1-100 characters.",
	),
	COLLAPSIBLE_ITEM_COMPONENTS_EMPTY: error(
		R(2062),
		"A collapsible item needs at least 1 component.",
	),
	OVERFLOW_MENU_GROUPS_COUNT: error(R(2640), "An overflow menu has 1-8 groups."),
	OVERFLOW_MENU_TOO_MANY_ITEMS: error(
		R(2640),
		"An overflow menu has at most 8 items across all groups.",
	),
	OVERFLOW_MENU_GROUP_LABEL_LENGTH: error(R(2647), "Overflow menu group label is 1-80 characters."),
	OVERFLOW_MENU_GROUP_ITEMS_COUNT: error(R(2648), "An overflow menu group has 1-8 items."),
	MENU_ITEM_LABEL_LENGTH: error(R(2733), "Menu action item label is 1-80 characters."),
	MENU_ITEM_STYLE_INVALID: error(R(2734), "Menu action item style must be 1-3."),
	MENU_ITEM_DESCRIPTION_LENGTH: error(R(2735), "Menu action item description is 1-100 characters."),
	MENU_ITEM_URL_INVALID: error(
		R(2736),
		"Menu action item url must be a valid http(s) or discord:// URL.",
	),
	MENU_ITEM_URL_TOO_LONG: error(R(2736), "Menu action item url is at most 512 characters."),
	MENU_ITEM_REQUIRES_CUSTOM_ID: error(R(2740), "Non-link menu action items must have a custom_id."),
	MENU_ITEM_FORBIDS_URL: error(R(2740), "Non-link menu action items cannot have a url."),
	MENU_ITEM_LINK_REQUIRES_URL: error(R(2740), "Link menu action items (style 3) must have a url."),
	MENU_ITEM_LINK_FORBIDS_CUSTOM_ID: error(
		R(2740),
		"Link menu action items (style 3) cannot have a custom_id.",
	),

	// Modal
	MODAL_TITLE_TOO_LONG: error(I(322), "Modal title is at most 45 characters."),
	MODAL_TITLE_EMPTY: warning(I(322), "Modal title should not be empty."),
	MODAL_COMPONENTS_COUNT: error(I(323), "A modal has 1-5 top-level components."),
	LABEL_TEXT_TOO_LONG: error(R(2141), "Label label is at most 45 characters."),
	LABEL_DESCRIPTION_TOO_LONG: error(R(2142), "Label description is at most 100 characters."),
	FILE_UPLOAD_MIN_VALUES_OUT_OF_RANGE: error(R(2236), "File upload min_values is 0-10."),
	FILE_UPLOAD_MAX_VALUES_OUT_OF_RANGE: error(R(2237), "File upload max_values is at most 10."),
	FILE_UPLOAD_TOO_MANY_FILE_TYPES: error(R(2239), "File upload file_types has at most 10 entries."),
	FILE_UPLOAD_FILE_TYPE_INVALID: error(
		R(2239),
		'file_types entries are "image", "video", "audio" or a dot-prefixed extension like ".pdf".',
	),
	RADIO_GROUP_OPTIONS_COUNT: error(R(2352), "A radio group has 2-10 options."),
	RADIO_GROUP_MULTIPLE_DEFAULTS: warning(
		R(2343),
		"A radio group selects exactly one option; mark at most one default.",
	),
	RADIO_OPTION_VALUE_TOO_LONG: error(
		R(2359),
		"Radio group option value is at most 100 characters.",
	),
	RADIO_OPTION_LABEL_TOO_LONG: error(
		R(2360),
		"Radio group option label is at most 100 characters.",
	),
	RADIO_OPTION_DESCRIPTION_TOO_LONG: error(
		R(2361),
		"Radio group option description is at most 100 characters.",
	),
	CHECKBOX_GROUP_OPTIONS_COUNT: error(R(2447), "A checkbox group has 1-10 options."),
	CHECKBOX_GROUP_MIN_VALUES_OUT_OF_RANGE: error(R(2448), "Checkbox group min_values is 0-10."),
	CHECKBOX_GROUP_MAX_VALUES_OUT_OF_RANGE: error(R(2449), "Checkbox group max_values is 1-10."),
	CHECKBOX_OPTION_VALUE_TOO_LONG: error(
		R(2458),
		"Checkbox group option value is at most 100 characters.",
	),
	CHECKBOX_OPTION_LABEL_TOO_LONG: error(
		R(2459),
		"Checkbox group option label is at most 100 characters.",
	),
	CHECKBOX_OPTION_DESCRIPTION_TOO_LONG: error(
		R(2460),
		"Checkbox group option description is at most 100 characters.",
	),
	COLOR_PICKER_DEFAULT_OUT_OF_RANGE: error(R(2789), "Color picker default is 0-16777215."),
} satisfies Record<string, RuleDef>;

export type RuleCode = keyof typeof RULE_DEFS;

export const RULES: ReadonlyArray<RuleInfo> = Object.entries(RULE_DEFS).map(([code, def]) => ({
	code,
	...def,
}));
