/**
 * The `data-dp-path` contract: every rendered payload node carries its JSON path, the exact string
 * `@previewcord/validate` reports (`$.components[0].accessory`, `$.embeds[1].fields[2]`).
 * See docs/dp-path.md.
 */
export const DP_PATH_ATTRIBUTE = "data-dp-path";

/** The payload itself. `Message` and `Modal` start every path here. */
export const ROOT_PATH = "$";

/** Attributes for the element that draws the node at `path`; nothing when no path is known. */
export function dpPath(path: string | undefined): { "data-dp-path"?: string } {
	return path ? { [DP_PATH_ATTRIBUTE]: path } : {};
}

/** `childPath("$.components[0]", "accessory")`, `childPath(path, "fields", 2)`; undefined in, undefined out. */
export function childPath(
	parent: string | undefined,
	key: string,
	index?: number,
): string | undefined {
	if (parent === undefined) return undefined;
	return index === undefined ? `${parent}.${key}` : `${parent}.${key}[${index}]`;
}

export interface RenderableNode {
	path: string;
	/** What the node is, for messages: `embed.author`, `component.2`, `poll.answer`. */
	kind: string;
	/** Plain text (no markdown) that must appear inside the element. */
	text?: string;
	/** The element must contain media: an image with a source, a video, or a placeholder. */
	media?: true;
	/** The element must show this emoji, as an image or as its unicode character. */
	emoji?: { id?: string; name?: string };
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
	typeof value === "object" && value !== null && !Array.isArray(value);
const objects = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isObject) : []);
/** Visits the objects of a list with their payload index, which malformed entries do not shift. */
const eachObject = (value: unknown, visit: (item: Json, index: number) => void): void => {
	if (Array.isArray(value)) value.forEach((item, i) => isObject(item) && visit(item, i));
};
const text = (value: unknown): { text?: string } =>
	typeof value === "string" && value.trim() ? { text: value } : {};
const emoji = (value: unknown): { emoji?: { id?: string; name?: string } } =>
	isObject(value) && (value.id || value.name)
		? {
				emoji: {
					...(value.id ? { id: String(value.id) } : {}),
					...(value.name ? { name: String(value.name) } : {}),
				},
			}
		: {};

const IS_COMPONENTS_V2 = 1 << 15;
/** Whether a text slot draws anything. A number or boolean still draws, so validation can name it. */
export function drawsText<T>(value: T): value is NonNullable<T> {
	return typeof value === "string" ? value.trim() !== "" : Boolean(value);
}

/** Images one embed shows, its own included. */
export const MAX_EMBED_IMAGES = 4;

/**
 * An unfurled image or GIF link, which Discord draws as the media alone, without an embed card. An
 * `image` embed with text of its own keeps its card: Discord turns one sent by a bot into `rich`.
 */
export function isBareMedia(embed: unknown): boolean {
	if (!isObject(embed)) return false;
	if (embed.type === "gifv") return isObject(embed.video) || isObject(embed.image);
	return (
		embed.type === "image" &&
		(isObject(embed.image) || isObject(embed.thumbnail)) &&
		embed.title == null &&
		!(isObject(embed.author) && embed.author.name) &&
		!embed.description &&
		!(isObject(embed.footer) && embed.footer.text) &&
		!embed.timestamp &&
		objects(embed.fields).length === 0
	);
}

const hasUrl = (media: unknown): boolean => isObject(media) && Boolean(media.url);
/** A video needs a thumbnail as its poster, and then replaces the embed's other media. */
const playsVideo = (embed: Json): boolean => hasUrl(embed.video) && hasUrl(embed.thumbnail);
const SELECT_TYPES = new Set([3, 5, 6, 7, 8]);

/**
 * Every node of a payload that Discord draws in its resting state, in document order. Nodes hidden
 * until a click are left out: options of a closed select, items of a closed overflow menu, and the
 * components of a collapsed Collapsible item.
 */
export function renderableNodes(payload: unknown): RenderableNode[] {
	const nodes: RenderableNode[] = [];
	if (!isObject(payload)) return nodes;
	const isV2 = (Number(payload.flags ?? 0) & IS_COMPONENTS_V2) !== 0;
	const add = (path: string, kind: string, expects: Omit<RenderableNode, "path" | "kind"> = {}) =>
		nodes.push({ path, kind, ...expects });

	const component = (c: Json, path: string): void => {
		const type = Number(c.type);
		const kind = `component.${type}`;
		const children = (key: string) =>
			eachObject(c[key], (child, i) => component(child, `${path}.${key}[${i}]`));
		const list = type === 17 ? c.components : type === 12 || type === 24 ? c.items : undefined;
		// Discord draws nothing for an empty container, gallery or collapsible.
		if ([12, 17, 24].includes(type) && objects(list).length === 0) return;
		// A small separator without a divider is only the gap between its neighbours.
		if (type === 14 && c.divider === false && c.spacing !== 2) return;
		if (SELECT_TYPES.has(type)) {
			const chosen = objects(c.options).filter((o) => o.default === true);
			const single = chosen.length === 1 ? chosen[0] : undefined;
			const hasDefault = chosen.length > 0 || objects(c.default_values).length > 0;
			add(path, kind, single ? text(single.label) : hasDefault ? {} : text(c.placeholder));
			return;
		}
		switch (type) {
			case 2:
				add(path, kind, { ...text(c.label), ...emoji(c.emoji) });
				return;
			case 4:
				add(path, kind, text(c.value ?? c.placeholder));
				return;
			case 9:
				add(path, kind);
				children("components");
				if (isObject(c.accessory)) component(c.accessory, `${path}.accessory`);
				return;
			case 11:
				add(path, kind, { media: true });
				return;
			case 12:
				add(path, kind);
				eachObject(c.items, (_, i) =>
					add(`${path}.items[${i}]`, "media-gallery.item", { media: true }),
				);
				return;
			case 18:
				add(path, kind, text(c.label));
				if (isObject(c.component)) component(c.component, `${path}.component`);
				return;
			case 21:
			case 22:
				add(path, kind);
				eachObject(c.options, (option, i) =>
					add(`${path}.options[${i}]`, `${kind}.option`, text(option.label)),
				);
				return;
			case 24:
				add(path, kind);
				eachObject(c.items, (item, i) => {
					add(`${path}.items[${i}]`, "collapsible.item", text(item.label));
					if (item.expanded === true)
						eachObject(item.components, (child, j) =>
							component(child, `${path}.items[${i}].components[${j}]`),
						);
				});
				return;
			default:
				add(path, kind);
				children("components");
		}
	};

	if (typeof payload.title === "string") add("$.title", "modal.title", text(payload.title));
	const embeds = objects(payload.embeds);
	// A message that is only the link of an image or GIF shows the media without the link.
	const linkHidden =
		embeds.length === 1 &&
		isBareMedia(embeds[0]) &&
		typeof payload.content === "string" &&
		payload.content.trim() === embeds[0]?.url;
	if (drawsText(payload.content) && !linkHidden) add("$.content", "content");

	const byUrl = new Map<unknown, { images: number; video: boolean }>();
	eachObject(payload.embeds, (embed, i) => {
		const path = `$.embeds[${i}]`;
		if (isBareMedia(embed)) {
			add(path, "embed", { media: true });
			return;
		}
		// The client draws one embed per url: a later one adds its image and is otherwise dropped.
		const lead = embed.url ? byUrl.get(embed.url) : undefined;
		if (lead) {
			if (hasUrl(embed.image) && ++lead.images <= MAX_EMBED_IMAGES && !lead.video)
				add(`${path}.image`, "embed.image", { media: true });
			return;
		}
		if (embed.url)
			byUrl.set(embed.url, { images: hasUrl(embed.image) ? 1 : 0, video: playsVideo(embed) });
		add(path, "embed");
		if (isObject(embed.provider) && embed.provider.name)
			add(`${path}.provider`, "embed.provider", text(embed.provider.name));
		if (isObject(embed.author) && embed.author.name)
			add(`${path}.author`, "embed.author", {
				...text(embed.author.name),
				...(embed.author.icon_url ? { media: true as const } : {}),
			});
		for (const key of ["title", "description"] as const)
			if (drawsText(embed[key])) add(`${path}.${key}`, `embed.${key}`);
		eachObject(embed.fields, (_, j) => add(`${path}.fields[${j}]`, "embed.field"));
		for (const key of playsVideo(embed) ? ["video"] : ["image", "thumbnail"])
			if (hasUrl(embed[key])) add(`${path}.${key}`, `embed.${key}`, { media: true });
		if (isObject(embed.footer) && embed.footer.text)
			add(`${path}.footer`, "embed.footer", {
				...text(embed.footer.text),
				...(embed.footer.icon_url ? { media: true as const } : {}),
			});
		if (embed.timestamp) add(`${path}.timestamp`, "embed.timestamp");
	});

	// Discord lists an uploaded file on its own only when nothing else in the message shows it.
	const shown = JSON.stringify([payload.embeds, payload.components]);
	eachObject(payload.attachments, (file, i) => {
		if (!isV2 && !shown.includes(JSON.stringify(`attachment://${String(file.filename)}`)))
			add(`$.attachments[${i}]`, "attachment");
	});
	if (isObject(payload.poll)) {
		add("$.poll", "poll", isObject(payload.poll.question) ? text(payload.poll.question.text) : {});
		eachObject(payload.poll.answers, (answer, i) => {
			const media = isObject(answer.poll_media) ? answer.poll_media : {};
			add(`$.poll.answers[${i}]`, "poll.answer", { ...text(media.text), ...emoji(media.emoji) });
		});
	}
	eachObject(payload.components, (c, i) => component(c, `$.components[${i}]`));
	return nodes;
}
