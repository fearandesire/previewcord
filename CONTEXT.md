# Context — previewcord

## Domain glossary

| Term                 | Meaning                                                                                                                             |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| **Message**          | A Discord message object. May contain content, embeds, components, and files.                                                       |
| **Embed**            | Rich content block with optional color pill, author, title, description, fields, image, thumbnail, footer. Typed as `APIEmbed`.     |
| **Action Row**       | A row of interactive components (buttons, select menus). Max 5 per message. Typed as `APIActionRowComponent`.                       |
| **Component Type**   | Integer discriminant from `discord-api-types` `ComponentType` enum. 1=ActionRow, 2=Button, 3=StringSelect, 4=TextInput, 9=Section.  |
| **IS_COMPONENTS_V2** | `flags & (1 << 15)`. When set, the message uses V2 layout (Container/Section/etc) instead of classic embeds+rows.                   |
| **DraftFile**        | `{ name: string; url: string }` — resolves `attachment://name` URIs before render.                                                  |
| **Author type**      | The `author` field on `RenderMessage` (our wrapper) — NOT `APIEmbed.author`. Controls the message header (avatar, username, badge). |
| **Attachment URI**   | `attachment://filename.ext` — Discord's scheme for files uploaded with the message. Must be resolved to a real URL before render.   |
| **CDN base**         | `https://cdn.discordapp.com` — default base for avatar/attachment URLs. Overridable for offline renders.                            |

## Rendering-fidelity rules

1. Discord's own design tokens, extracted from the live web client CSS, live in
   `packages/core/src/tokens/discord.generated.ts` (`getDiscordTokens("dark" | "light" | "ash" | "onyx")`, keyed by
   Discord's CSS variable names). Regenerate with `bun run tokens:extract`; never edit by hand.
   The same run writes the client's component rules (embeds, message chrome, buttons, markdown,
   reactions, polls, modal inputs) to the git-ignored `.discord-css/reference/components.css`.
   Some components still read the older `packages/core/src/lib/theme.ts` (`getTheme("dark")`), and move to
   the extracted tokens slice by slice.
   The Tailwind stylesheet (`packages/core/src/styles/tailwind.css`) should stay aligned to these values.
   Load-bearing tokens (dark mode default):
   - `--discord-bg`: `#313338` (message area)
   - `--discord-bg-secondary`: `#2b2d31` (embed background)
   - `--discord-bg-tertiary`: `#1e1f22` (sidebar)
   - `--discord-text-normal`: `#dbdee1`
   - `--discord-text-muted`: `#80848e`
   - `--discord-link`: `#00a8fc`
   - `--discord-blurple`: `#5865f2`
2. Embed color pill is exactly 4px wide, full embed height, `border-radius: 4px 0 0 4px`.
3. Embed background is `#2b2d31` in dark mode; embed has `border-radius: 4px`.
4. Field inline layout: max 3 per row; enforced by `groupFields()` in `lib/fieldLayout.ts`.
5. Thumbnail: fixed 80×80, right-aligned, `border-radius: 3px`.
6. Footer icon: 16×16 circle.
7. Author icon: 24×24 circle.

## Package map

| Package                 | Role          | Key exports                                                  |
| ----------------------- | ------------- | ------------------------------------------------------------ |
| `@previewcord/core`     | Renderer      | `<Message>`, `<Embed>`, `<Button>`, `<ActionRow>`, utilities |
| `@previewcord/png`      | PNG export    | `renderMessageToPng(data, opts?) → Promise<Buffer>`          |
| `@previewcord/builders` | Input adapter | `normalize(input)`, `fromBuilders(input) → RenderMessage`    |
| `@previewcord/validate` | Limit checks  | `validatePayload(payload)`, `RULES`                          |
| `previewcord`           | CLI and API   | `render`, `compare`, `validate`                              |
