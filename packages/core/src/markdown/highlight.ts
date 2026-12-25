import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import c from "highlight.js/lib/languages/c";
import cpp from "highlight.js/lib/languages/cpp";
import csharp from "highlight.js/lib/languages/csharp";
import css from "highlight.js/lib/languages/css";
import diff from "highlight.js/lib/languages/diff";
import dockerfile from "highlight.js/lib/languages/dockerfile";
import go from "highlight.js/lib/languages/go";
import ini from "highlight.js/lib/languages/ini";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import kotlin from "highlight.js/lib/languages/kotlin";
import lua from "highlight.js/lib/languages/lua";
import markdown from "highlight.js/lib/languages/markdown";
import php from "highlight.js/lib/languages/php";
import powershell from "highlight.js/lib/languages/powershell";
import python from "highlight.js/lib/languages/python";
import ruby from "highlight.js/lib/languages/ruby";
import rust from "highlight.js/lib/languages/rust";
import scss from "highlight.js/lib/languages/scss";
import sql from "highlight.js/lib/languages/sql";
import swift from "highlight.js/lib/languages/swift";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";

/**
 * The languages bot authors post most, registered on highlight.js core (Discord's default "v1" engine).
 * Every other fence tag renders as plain monospace, as the client does for languages it cannot load.
 */
const LANGUAGES = {
	bash,
	c,
	cpp,
	csharp,
	css,
	diff,
	dockerfile,
	go,
	ini,
	java,
	javascript,
	json,
	kotlin,
	lua,
	markdown,
	php,
	powershell,
	python,
	ruby,
	rust,
	scss,
	sql,
	swift,
	typescript,
	xml,
	yaml,
};

for (const [name, language] of Object.entries(LANGUAGES)) hljs.registerLanguage(name, language);

export interface HighlightToken {
	scopes: string[];
	text: string;
}

const ENTITIES: Record<string, string> = {
	"&amp;": "&",
	"&lt;": "<",
	"&gt;": ">",
	"&quot;": '"',
	"&#x27;": "'",
	"&#39;": "'",
};

/** Highlight `code` as `language`, returning flat tokens with their enclosing hljs scopes; null when unsupported. */
export function highlight(code: string, language: string): HighlightToken[] | null {
	if (!language || !hljs.getLanguage(language)) return null;
	const html = hljs.highlight(code, { language, ignoreIllegals: true }).value;
	const tokens: HighlightToken[] = [];
	const stack: string[][] = [];
	const re = /<span class="([^"]+)">|<\/span>|([^<]+)/g;
	for (let m = re.exec(html); m; m = re.exec(html)) {
		if (m[1] !== undefined) stack.push(m[1].split(" "));
		else if (m[2] !== undefined) {
			const text = m[2].replace(/&(?:amp|lt|gt|quot|#x27|#39);/g, (e) => ENTITIES[e] ?? e);
			tokens.push({ scopes: stack.flat(), text });
		} else stack.pop();
	}
	return tokens;
}
