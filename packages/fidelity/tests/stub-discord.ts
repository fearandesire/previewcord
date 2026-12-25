/**
 * A stand-in for Discord used to test the capture pipeline without credentials: REST routes,
 * a gateway that delivers INTERACTION_CREATE, and a web client page with the DOM contract in
 * src/capture/client.ts (SELECTORS). It records what the pipeline asked Discord to do.
 */
import type { Server, ServerWebSocket } from "bun";

interface StubMessage {
	id: string;
	type: number;
	content?: string;
	flags?: number;
	embeds: unknown[];
	components?: unknown[];
	attachments: { filename: string }[];
	reactions: string[];
	edited?: boolean;
	message_reference?: { message_id: string };
	poll?: unknown;
}

export interface StubDiscord {
	url: string;
	channelId: string;
	guildId: string;
	messages: Map<string, StubMessage>;
	deleted: string[];
	modal: { title: string } | undefined;
	stop(): void;
}

export function startStubDiscord(opts: {
	theme: "dark" | "light" | "ash";
	unfurl?: unknown[];
}): StubDiscord {
	const channelId = "900";
	const guildId = "800";
	const messages = new Map<string, StubMessage>();
	const tokens = new Map<string, string>();
	const sockets = new Set<ServerWebSocket<unknown>>();
	let nextId = 1000;
	let nextInteraction = 1;
	const stub: StubDiscord = {
		url: "",
		channelId,
		guildId,
		messages,
		deleted: [],
		modal: undefined,
		stop: () => server.stop(true),
	};
	const json = (body: unknown, status = 200) => Response.json(body, { status });
	const create = (m: Partial<StubMessage>): StubMessage => {
		const id = String(nextId++);
		const message = { id, type: 0, embeds: [], attachments: [], reactions: [], ...m };
		const link = message.content?.match(/^https:\/\/\S+$/)?.[0];
		if (link && !((message.flags ?? 0) & 4))
			message.embeds = opts.unfurl ?? [{ type: "link", url: link, title: "Unfurled" }];
		messages.set(id, message);
		return message;
	};
	const readBody = async (req: Request) => {
		if ((req.headers.get("content-type") ?? "").startsWith("multipart/form-data")) {
			const form = await req.formData();
			const body = JSON.parse(String(form.get("payload_json"))) as Record<string, unknown>;
			return { ...body, attachments: (body.attachments as { filename: string }[]) ?? [] };
		}
		return (await req.json().catch(() => ({}))) as Record<string, unknown>;
	};

	const page = (
		theme: string,
	) => `<!doctype html><html class="${theme === "dark" ? "theme-dark theme-darker" : theme === "ash" ? "theme-dark" : "theme-light"} visual-refresh"><head><meta charset="utf-8">
<style>body{margin:0;background:${theme !== "light" ? "#393a41" : "#fff"};color:${theme !== "light" ? "#f3f3f4" : "#2e2e34"};font:16px sans-serif}
li{list-style:none;padding:8px 16px;width:600px}[role=listbox]{position:absolute;background:#222;color:#fff;padding:8px}
[role=dialog]{position:fixed;top:40px;left:40px;width:440px;padding:16px;background:#2b2d31;color:#fff}</style></head>
<body><ol id="list"></ol><div role="textbox" data-slate-editor="true" contenteditable="true" style="border:1px solid #888;min-height:20px"></div>
<script src="/assets/web.stubbuild.js"></script>
<script>
const box=document.querySelector('[role=textbox]');
box.addEventListener('keydown',async e=>{
  if(e.key==='Tab'){e.preventDefault();document.execCommand('insertText',false,' ');}
  if(e.key==='Enter'){e.preventDefault();const m=box.textContent.match(/^\\/fixture\\s+(\\S+)/);box.textContent='';if(m)await fetch('/stub/command',{method:'POST',body:m[1]});}
});
async function poll(){
  const s=await (await fetch('/stub/state')).json();
  const list=document.getElementById('list');
  for(const m of s.messages){
    let li=document.getElementById('chat-messages-${channelId}-'+m.id);
    if(!li){li=document.createElement('li');li.id='chat-messages-${channelId}-'+m.id;list.append(li);}
    const select=JSON.stringify(m.components||[]).includes('"type":3');
    const overflow=JSON.stringify(m.components||[]).includes('"type":25');
    const html=(m.content||'')+(m.embeds.length?' [embed]':'')+(m.edited?' (edited)':'')+(m.reactions.length?' '+m.reactions.join(' '):'')+(select?'<div role="combobox" style="border:1px solid #777;padding:4px">Choose</div>':'')+(overflow?'<div aria-haspopup="menu" style="border:1px solid #777;padding:4px">⋯</div>':'');
    if(li.dataset.html!==html){li.dataset.html=html;li.innerHTML=html;const c=li.querySelector('[role=combobox]');if(c)c.onclick=()=>{const l=document.createElement('div');l.setAttribute('role','listbox');l.textContent='Option one';document.body.append(l);};const o=li.querySelector('[aria-haspopup=menu]');if(o)o.onclick=()=>{const l=document.createElement('div');l.setAttribute('role','menu');l.style.position='absolute';l.textContent='Kick';document.body.append(l);};}
  }
  for(const li of [...list.children]) if(!s.messages.some(m=>li.id.endsWith('-'+m.id))) li.remove();
  let d=document.querySelector('[role=dialog]');
  if(s.modal&&!d){d=document.createElement('div');d.setAttribute('role','dialog');d.textContent=s.modal.title;document.body.append(d);}
  if(!s.modal&&d)d.remove();
  setTimeout(poll,100);
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){fetch('/stub/escape',{method:'POST'});document.querySelectorAll('[role=listbox],[role=menu]').forEach(n=>n.remove());}});
poll();
</script></body></html>`;

	const server: Server<unknown> = Bun.serve({
		port: 0,
		hostname: "127.0.0.1",
		async fetch(req, srv) {
			const url = new URL(req.url);
			const p = url.pathname;
			if (p === "/gateway")
				return srv.upgrade(req, { data: undefined })
					? undefined
					: new Response("no", { status: 400 });
			if (p.startsWith("/channels/"))
				return new Response(page(opts.theme), { headers: { "content-type": "text/html" } });
			if (p === "/assets/web.stubbuild.js")
				return new Response("", { headers: { "content-type": "text/javascript" } });
			if (p === "/stub/state") return json({ messages: [...messages.values()], modal: stub.modal });
			if (p === "/stub/escape") {
				stub.modal = undefined;
				return json({});
			}
			if (p === "/stub/command") {
				const id = await req.text();
				const interaction = {
					id: String(nextInteraction++),
					token: `tok-${id}`,
					type: 2,
					data: { name: "fixture", options: [{ name: "id", value: id }] },
				};
				for (const ws of sockets)
					ws.send(JSON.stringify({ op: 0, s: 2, t: "INTERACTION_CREATE", d: interaction }));
				return json({});
			}
			if (req.headers.get("authorization") !== "Bot stub-token")
				return json({ message: "401: Unauthorized" }, 401);
			const api = p.replace(/^\/api\/v10/, "");
			let m: RegExpMatchArray | null;
			if (api === "/gateway/bot") return json({ url: `${stub.url.replace("http", "ws")}/gateway` });
			if (/^\/applications\/\w+\/guilds\/\w+\/commands$/.test(api)) return json({ id: "4242" });
			if ((m = api.match(/^\/channels\/(\w+)\/messages$/)) && req.method === "POST")
				return json(create((await readBody(req)) as Partial<StubMessage>));
			if (/^\/channels\/\w+\/messages$/.test(api) && req.method === "GET")
				return json(
					[...messages.values()].filter(
						(x) => Number(x.id) > Number(url.searchParams.get("after")),
					),
				);
			if ((m = api.match(/^\/channels\/\w+\/messages\/(\w+)$/))) {
				const msg = messages.get(m[1] ?? "");
				if (!msg) return json({ message: "Unknown Message" }, 404);
				if (req.method === "GET") return json(msg);
				if (req.method === "DELETE") {
					messages.delete(msg.id);
					stub.deleted.push(msg.id);
					return new Response(null, { status: 204 });
				}
				if (req.method === "PATCH") {
					Object.assign(msg, await readBody(req), { edited: true });
					return json(msg);
				}
			}
			if ((m = api.match(/^\/channels\/\w+\/messages\/(\w+)\/reactions\/([^/]+)\/@me$/))) {
				messages.get(m[1] ?? "")?.reactions.push(decodeURIComponent(m[2] ?? ""));
				return new Response(null, { status: 204 });
			}
			if ((m = api.match(/^\/channels\/\w+\/polls\/(\w+)\/expire$/))) {
				create({ type: 46, content: "poll ended" });
				return json(messages.get(m[1] ?? ""));
			}
			if ((m = api.match(/^\/interactions\/\w+\/([\w-]+)\/callback$/))) {
				const body = (await readBody(req)) as {
					type: number;
					data: Partial<StubMessage> & { title?: string };
				};
				if (body.type === 9) stub.modal = { title: body.data.title ?? "" };
				else tokens.set(m[1] ?? "", create({ ...body.data, type: 20 }).id);
				return new Response(null, { status: 204 });
			}
			if ((m = api.match(/^\/webhooks\/\w+\/([\w-]+)\/messages\/@original$/)))
				return json(messages.get(tokens.get(m[1] ?? "") ?? ""));
			return json({ message: `stub: no route ${req.method} ${api}` }, 404);
		},
		websocket: {
			open(ws) {
				sockets.add(ws);
				ws.send(JSON.stringify({ op: 10, s: null, t: null, d: { heartbeat_interval: 30000 } }));
			},
			message(ws, data) {
				const packet = JSON.parse(String(data)) as { op: number; d: { token?: string } };
				if (packet.op === 2)
					ws.send(
						packet.d.token === "stub-token"
							? JSON.stringify({ op: 0, s: 1, t: "READY", d: {} })
							: JSON.stringify({ op: 9, s: null, t: null, d: false }),
					);
			},
			close(ws) {
				sockets.delete(ws);
			},
		},
	});
	stub.url = `http://127.0.0.1:${server.port}`;
	return stub;
}
