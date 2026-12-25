# Third-party notices

The MIT license in `LICENSE` covers this project's own code. The work below keeps its own license.

Each published package carries the notices for what it bundles: see `packages/cli/THIRD_PARTY_NOTICES.md`, `packages/core/THIRD_PARTY_NOTICES.md` and `packages/png/THIRD_PARTY_NOTICES.md`. The compiled stylesheet `dist/previewcord.css` in `@previewcord/core` is built with Tailwind CSS (MIT, Copyright (c) Tailwind Labs, Inc.) and keeps its license banner.

## Twemoji

Emoji artwork from [@discordapp/twemoji](https://github.com/discord/twemoji) 17.0.3, in `packages/png/assets/twemoji.json.br` and in pictures that show emoji. Graphics are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); the code is MIT. The SVG files are unchanged, packed into one compressed file.

```text
MIT License

Copyright (c) 2022–present Jason Sofonia & Justine De Caires
Copyright (c) 2014–2021 Twitter

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Lucide

Some interface and file-type icons in `packages/core/src/components/chrome/Icon.tsx` and `packages/core/src/lib/fileIcons.ts` come from [Lucide](https://lucide.dev), some moved or scaled.

```text
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

The MIT License (MIT), for the icons Lucide derived from Feather

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Discord material

previewcord draws messages the way Discord's client does, so some of this repository comes from that client. It belongs to Discord Inc., and the MIT license does not grant rights to it:

- Color, size and radius values in `packages/core/src/tokens/discord.generated.ts`.
- The gg sans and gg mono fonts. They are not included in this repository, the npm packages, CI artifacts or test fixtures. `previewcord fonts` downloads them from Discord's web client into each user's local cache at the user's request; they belong to Discord Inc. and must not be committed or redistributed.

"Discord" is a trademark of Discord Inc. This project is not affiliated with or endorsed by Discord.
