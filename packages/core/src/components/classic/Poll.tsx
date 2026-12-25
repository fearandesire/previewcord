import type React from "react";
import type { RenderPoll } from "../../types.js";
import type { RenderContext } from "../../lib/context.js";
import { childPath, dpPath, ROOT_PATH } from "../../lib/dpPath.js";
import { renderMarkdown } from "../../markdown/render.js";
import { Emoji } from "../chrome/Emoji.js";
import { Icon, Radio } from "../chrome/Icon.js";

/** The client's "time left" label: whole days while more than one remains, then hours, then minutes. */
export function pollTimeLeft(expiry: Date, now: Date): string | undefined {
	const ms = expiry.getTime() - now.getTime();
	if (ms <= 0) return undefined;
	const days = Math.floor(ms / 86_400_000);
	if (days > 1) return `${days}d left`;
	const hours = Math.floor(ms / 3_600_000);
	if (hours > 1) return `${hours}h left`;
	const minutes = Math.floor(ms / 60_000);
	return minutes === 0 ? "< 1m left" : `${minutes}m left`;
}

const votesLabel = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "vote" : "votes"}`;

function CircleCheck({
	size,
	color,
	background,
}: {
	size: number;
	color: string;
	background: string;
}) {
	return (
		<span
			style={{ position: "relative", display: "flex", width: size, height: size, flexShrink: 0 }}
		>
			<span
				style={{
					position: "absolute",
					inset: size * 0.15,
					borderRadius: "50%",
					backgroundColor: background,
				}}
			/>
			<span style={{ position: "relative", display: "flex" }}>
				<Icon name="CircleCheck" size={size} color={color} />
			</span>
		</span>
	);
}

/** A poll as the viewer sees it: open (radio buttons or checkboxes, Vote button) or with results once voted or closed. */
export function Poll({ poll, ctx }: { poll: RenderPoll; ctx: RenderContext }) {
	const { t } = ctx;
	const path = childPath(ROOT_PATH, "poll");
	const now = ctx.time.now ?? new Date();
	const expiry = poll.expiry
		? new Date(poll.expiry)
		: poll.duration
			? new Date(now.getTime() + poll.duration * 3_600_000)
			: undefined;
	const expired =
		poll.results?.is_finalized === true ||
		(expiry !== undefined && expiry.getTime() <= now.getTime());
	const counts = new Map(poll.results?.answer_counts?.map((c) => [c.id, c]) ?? []);
	const total = [...counts.values()].reduce((sum, c) => sum + c.count, 0);
	const leader = Math.max(0, ...[...counts.values()].map((c) => c.count));
	const hasVoted = [...counts.values()].some((c) => c.me_voted);
	const showResults = expired || hasVoted;
	const multi = poll.allow_multiselect;
	const md = (text: string) =>
		renderMarkdown(text, {
			theme: ctx.theme,
			cdnBase: ctx.cdnBase,
			inline: true,
			variant: "embed",
		});

	const details = [
		votesLabel(total),
		expired ? "Poll closed" : expiry ? (pollTimeLeft(expiry, now) ?? "Poll closed") : undefined,
	].filter(Boolean);

	return (
		<div style={{ margin: "4px 0" }}>
			<div
				{...dpPath(path)}
				style={{
					display: "flex",
					flexDirection: "column",
					boxSizing: "border-box",
					position: "relative",
					width: "100%",
					minWidth: 302,
					maxWidth: 472,
					padding: 16,
					overflow: "hidden",
					borderRadius: 8,
					border: `1px solid ${t["border-subtle"]}`,
					backgroundColor: t["background-surface-high"],
				}}
			>
				<div style={{ display: "grid", gap: "0 8px", gridTemplateColumns: "1fr 24px" }}>
					<div
						style={{
							fontSize: 16,
							lineHeight: "20px",
							fontWeight: 500,
							color: t["text-strong"],
							wordBreak: "break-word",
						}}
					>
						{md(poll.question.text ?? "")}
					</div>
					{!expired && (
						<div
							style={{
								gridRow: 2,
								margin: "4px 0 0",
								fontSize: 14,
								lineHeight: "18px",
								color: t["text-muted"],
							}}
						>
							{multi ? "Select one or more answers" : "Select one answer"}
						</div>
					)}
				</div>
				<div
					style={{
						display: "grid",
						gap: 8,
						gridAutoRows: "1fr",
						gridTemplateColumns: "1fr",
						margin: "8px 0 16px",
					}}
				>
					{poll.answers.map((answer, i) => {
						const c = counts.get(answer.answer_id ?? i + 1);
						const votes = c?.count ?? 0;
						const percent = total === 0 ? 0 : Math.round((votes / total) * 100);
						const victor = expired && votes > 0 && votes >= leader;
						const mine = c?.me_voted === true;
						const fill = victor
							? t["polls-victor-fill"]
							: mine
								? t["polls-voted-fill"]
								: t["interactive-background-active"];
						const border = victor
							? t["status-positive"]
							: mine
								? t["control-brand-foreground"]
								: "transparent";
						let trailing: React.ReactNode = null;
						if (!showResults)
							trailing = multi ? (
								<span
									style={{
										boxSizing: "border-box",
										width: 20,
										height: 20,
										border: `2px solid ${t["text-default"]}`,
										borderRadius: 3,
										flexShrink: 0,
									}}
								/>
							) : (
								<Radio
									size={24}
									selected={false}
									ring={t["text-default"]}
									dot={t["control-brand-foreground"]}
								/>
							);
						else if (mine || victor)
							trailing = (
								<CircleCheck
									size={24}
									color={victor ? t["control-connected-background-default"] : "#5865f2"}
									background="#ffffff"
								/>
							);
						return (
							<div key={i} {...dpPath(childPath(path, "answers", i))} style={{ display: "flex" }}>
								<div
									style={{
										display: "flex",
										alignItems: "center",
										gap: 8,
										boxSizing: "border-box",
										position: "relative",
										width: "100%",
										minHeight: 50,
										padding: "8px 16px",
										overflow: "hidden",
										borderRadius: 8,
										outline: `1px solid ${showResults ? border : "transparent"}`,
										backgroundColor: t["background-mod-muted"],
										color: t["text-default"],
										wordBreak: "break-word",
										zIndex: 1,
									}}
								>
									{showResults && (
										<span
											aria-hidden
											style={{
												position: "absolute",
												top: 0,
												bottom: 0,
												left: 0,
												width: `${percent}%`,
												backgroundColor: fill,
												zIndex: -1,
											}}
										/>
									)}
									{answer.poll_media.emoji && (
										<Emoji
											emoji={answer.poll_media.emoji}
											size={24}
											cdnBase={ctx.cdnBase}
											style={{ marginRight: 2 }}
										/>
									)}
									<span
										style={{
											marginRight: "auto",
											fontSize: 14,
											lineHeight: "18px",
											fontWeight: 600,
										}}
									>
										{md(answer.poll_media.text ?? "")}
									</span>
									{showResults && (
										<div
											style={{
												display: "flex",
												alignItems: "center",
												gap: 8,
												whiteSpace: "nowrap",
											}}
										>
											<span style={{ fontSize: 12, lineHeight: "16px", fontWeight: 600 }}>
												{votesLabel(votes)}
											</span>
											<span style={{ fontSize: 16, lineHeight: "20px", fontWeight: 600 }}>
												{percent}%
											</span>
										</div>
									)}
									{trailing}
								</div>
							</div>
						);
					})}
				</div>
				<div
					style={{
						display: "flex",
						flexWrap: "wrap",
						alignItems: "center",
						gap: 16,
						minHeight: 38,
						fontSize: 14,
						lineHeight: "18px",
					}}
				>
					<div
						style={{
							display: "flex",
							whiteSpace: "nowrap",
							marginRight: "auto",
							color: t["text-muted"],
						}}
					>
						{details.map((d, i) => (
							<span key={i}>
								{i > 0 && <span style={{ margin: "0 0.5rem" }}>∙</span>}
								{d}
							</span>
						))}
					</div>
					{!showResults && (
						<span style={{ color: t["text-default"], fontWeight: 500, cursor: "pointer" }}>
							Show results
						</span>
					)}
					{!expired && (
						<button
							type="button"
							disabled={!hasVoted}
							style={{
								boxSizing: "border-box",
								height: 32,
								minWidth: 60,
								padding: "3px 11px",
								borderRadius: 8,
								border: `1px solid ${hasVoted ? t["border-muted"] : t["control-primary-border-default"]}`,
								backgroundColor: hasVoted
									? t["control-secondary-background-default"]
									: t["control-primary-background-default"],
								color: hasVoted
									? t["control-secondary-text-default"]
									: t["control-primary-text-default"],
								fontFamily: "inherit",
								fontSize: 14,
								lineHeight: "18px",
								fontWeight: 500,
								opacity: hasVoted ? 1 : 0.5,
							}}
						>
							{hasVoted ? "Remove Vote" : "Vote"}
						</button>
					)}
				</div>
			</div>
		</div>
	);
}
