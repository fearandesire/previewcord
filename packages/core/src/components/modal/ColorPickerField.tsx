import type { APIColorPickerComponent } from "discord-api-types/v10";
import { decimalToHex } from "../../lib/color.js";
import { rgbToHsv } from "../../lib/hsv.js";
import { ChevronLargeDownIcon, CircleXIcon } from "../icons.js";
import { inputFrame, TEXT, type DiscordTokenSet, type InputState } from "./tokens.js";

interface ColorPickerFieldProps {
	picker: APIColorPickerComponent;
	tokens: DiscordTokenSet;
	state: InputState;
	open: boolean;
}

const HUES = "linear-gradient(90deg, #f00, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00)";

/** The popout under the field: a saturation and value square, a hue bar and a hex input. */
function Picker({ color, tokens }: { color: number; tokens: DiscordTokenSet }) {
	const { h, s, v } = rgbToHsv(color);
	return (
		<div
			style={{
				display: "flex",
				flexDirection: "column",
				gap: 16,
				boxSizing: "content-box",
				width: 220,
				marginTop: 8,
				padding: 16,
				backgroundColor: tokens["background-base-low"],
				border: `1px solid ${tokens["border-subtle"]}`,
				borderRadius: 4,
				boxShadow: tokens["shadow-high"],
			}}
		>
			<div>
				<div
					style={{
						position: "relative",
						height: 150,
						borderRadius: 3,
						background: `linear-gradient(0deg, #000, transparent), linear-gradient(90deg, #fff, transparent), hsl(${h} 100% 50%)`,
					}}
				>
					<span
						style={{
							position: "absolute",
							top: `${(1 - v) * 100}%`,
							left: `${s * 100}%`,
							width: 4,
							height: 4,
							borderRadius: "50%",
							transform: "translate(-2px, -2px)",
							boxShadow:
								"0 0 0 1.5px #fff, inset 0 0 1px 1px rgb(0 0 0 / 0.3), 0 0 1px 2px rgb(0 0 0 / 0.4)",
						}}
					/>
				</div>
				<div
					style={{
						position: "relative",
						height: 8,
						margin: "8px 0",
						borderRadius: 3,
						background: HUES,
					}}
				>
					<span
						style={{
							position: "absolute",
							top: -4,
							left: `${(h / 360) * 100}%`,
							width: 8,
							height: 16,
							borderRadius: 3,
							transform: "translateX(-4px)",
							backgroundColor: "#ffffff",
							boxShadow: "0 0 2px rgb(0 0 0 / 0.6)",
						}}
					/>
				</div>
			</div>
			<div
				style={{
					...inputFrame(tokens, "focused"),
					display: "flex",
					alignItems: "center",
					gap: 4,
					height: 40,
					paddingInline: 12,
					...TEXT["body-md/normal"],
				}}
			>
				<span style={{ color: tokens["text-muted"] }}>#</span>
				{color.toString(16).padStart(6, "0")}
			</div>
		</div>
	);
}

/** The client's color field: a swatch and hex value in an input frame, with a clear button when optional. */
export function ColorPickerField({ picker, tokens, state, open }: ColorPickerFieldProps) {
	const hex = decimalToHex(picker.default)?.toUpperCase();
	return (
		<div>
			<div
				style={{
					...inputFrame(tokens, open && state === "default" ? "focused" : state),
					display: "flex",
					alignItems: "stretch",
					minHeight: 40,
					padding: 0,
					...TEXT["body-md/normal"],
				}}
			>
				<div
					style={{
						flex: 1,
						minWidth: 0,
						display: "flex",
						alignItems: "center",
						gap: 8,
						padding: "0 4px 0 12px",
					}}
				>
					<span
						aria-hidden
						style={{
							flexShrink: 0,
							width: 20,
							height: 20,
							borderRadius: 4,
							...(hex
								? { backgroundColor: hex, boxShadow: `inset 0 0 0 1px ${tokens["border-subtle"]}` }
								: {
										background: `linear-gradient(135deg, transparent calc(50% - 1px), ${tokens["icon-muted"]} calc(50% - 1px), ${tokens["icon-muted"]} calc(50% + 1px), transparent calc(50% + 1px))`,
										boxShadow: `inset 0 0 0 1.5px ${tokens["icon-muted"]}`,
									}),
						}}
					/>
					<span
						style={{
							flex: 1,
							minWidth: 0,
							fontVariantNumeric: "tabular-nums",
							color: hex ? tokens["text-default"] : tokens["text-subtle"],
						}}
					>
						{hex ?? "Choose a color"}
					</span>
				</div>
				{hex && picker.required === false && (
					<span
						aria-label="Clear selection"
						style={{
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							boxSizing: "border-box",
							width: 24,
							padding: "0 4px",
							flexShrink: 0,
							color: tokens["icon-subtle"],
						}}
					>
						<CircleXIcon size={16} />
					</span>
				)}
				<span
					style={{
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						boxSizing: "border-box",
						width: 36,
						paddingRight: 4,
						flexShrink: 0,
						color: tokens["icon-strong"],
						transform: open ? "rotate(180deg)" : undefined,
					}}
				>
					<ChevronLargeDownIcon size={20} />
				</span>
			</div>
			{open && <Picker color={hex ? (picker.default ?? 0) : 0} tokens={tokens} />}
		</div>
	);
}
