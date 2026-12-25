# The `data-dp-path` contract

Every element that draws a payload node carries `data-dp-path`, the node's JSON path. Tools use it to
find a node in the output: the presence gate checks that nothing in a payload was dropped, and
isolated export crops one component.

## Rules

1. **Paths are the exact strings `@previewcord/validate` reports**, rooted at `$`, the Discord
   payload: `$.content`, `$.embeds[0].fields[2]`, `$.components[0].components[1].accessory`,
   `$.components[0].items[3]`, `$.poll.answers[1]`. To find the
   element an issue is about, look up its path, then drop the last segment until an element matches:
   `$.embeds[0].footer.text` is drawn by `$.embeds[0].footer`. An issue about a whole list or the
   payload (`$.embeds`, `$`) has no element. A modal's root is its callback data: `$.title`,
   `$.components[0].component`.
2. **Indexes are payload indexes**, not positions after filtering or regrouping. A malformed entry
   has no element but still counts. Inline fields laid
   out in rows keep their own `fields[n]`.
3. **One element per path**, the outermost element that belongs to that node alone, so its box is the
   node's box. A spoiler cover belongs to its node.
4. **Which nodes:** the list `renderableNodes(payload)` returns, in `packages/core/src/lib/dpPath.ts`.
   Nodes hidden until a click (options of a closed select, items of a closed overflow menu, the
   contents of a collapsed Collapsible item) are not in the list. When a preview draws them open, they
   carry their path too.
5. **Merged embeds:** the client draws one embed per `url`. A later embed with the same `url`
   contributes only its image, on `embeds[n].image`, up to four images in all; `embeds[n]` itself has
   no element, and without an image nothing of it is drawn.
6. **Unfurled links:** an `image` embed without text or a timestamp of its own, or a `gifv` embed with a video or
   image, draws as the media alone. `embeds[n]` is then its only node, and `content` has no element
   when it is just that embed's link. With a `video` and a `thumbnail`, an embed draws only the
   player: the thumbnail is its poster, and `image` is not drawn.
7. **Attachments:** `attachments[n]` is the message's own list. A file that an embed or component
   shows through `attachment://` has no element of its own, and neither has any file of a Components
   V2 message.
8. **Missing data still renders.** An unresolved attachment draws a placeholder that carries the path.

## Applying it in a component

Components take an optional `path` prop and spread `dpPath(path)` on their element. Children get
theirs from `childPath`. Without a `path`, no attribute is written, so standalone use is unchanged.

```tsx
export function Section({ component, path, ...rest }: SectionProps) {
	return (
		<div {...dpPath(path)}>
			{component.components.map((child, i) => (
				<TextDisplay key={i} component={child} path={childPath(path, "components", i)} />
			))}
			<Thumbnail component={component.accessory} path={childPath(path, "accessory")} />
		</div>
	);
}
```

`Message` and `Modal` start the paths: `childPath(ROOT_PATH, "components", i)` is `$.components[i]`.
