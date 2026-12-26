import type React from "react";

/**
 * Icons on a 24×24 grid. The stroked ones are Lucide's, some moved or scaled (ISC, see
 * THIRD_PARTY_NOTICES.md); the filled ones were drawn for this project.
 * A shape with a `width` is stroked at that width, one without is filled.
 */
const disc = "M12 1.25a10.75 10.75 0 1 1 0 21.5 10.75 10.75 0 0 1 0-21.5Z";

const SHAPES = {
	CheckmarkSmallBold: { d: "M18.4 7.2 9.6 16l-4-4", width: 3 },
	CheckmarkLarge: { d: "M21 6 8.6 18.4 3 12.8", width: 2 },
	Check: { d: "M20.5 7 9.2 18.3l-5.4-5.4", width: 2 },
	ChevronSmallDown: { d: "m6 10 6 6 6-6", width: 2 },
	ChevronLargeDown: { d: "m4.2 8.4 7.8 7.8 7.8-7.8", width: 2 },
	XSmall: { d: "M18 6 6 18M6 6l12 12", width: 2 },
	WindowLaunch: {
		d: "M21 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6M21 3l-9 9M15 3h6v6",
		width: 2,
	},
	LinkExternal: { d: "M5.5 5.5h13v13M5.5 18.5l13-13", width: 2 },
	Eye: {
		d: "M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6",
		width: 2,
	},
	Text: { d: "M4 9h16M4 15h16M10 3 8 21M16 3l-2 18", width: 2 },
	Download: { d: "M12 17V3M6 11l6 6 6-6M19 21H5", width: 2 },
	MoreHorizontal: {
		d: "M12 11a1 1 0 1 1 0 2 1 1 0 0 1 0-2M19 11a1 1 0 1 1 0 2 1 1 0 0 1 0-2M5 11a1 1 0 1 1 0 2 1 1 0 0 1 0-2",
		width: 2,
	},
	ImageWarning: {
		d: "M11 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5M21 16l-3.09-3.09a2 2 0 0 0-2.82 0L7 21M9 7a2 2 0 1 1 0 4 2 2 0 0 1 0-4M18 3v5M18 11.5v.01",
		width: 2,
	},
	RoleShield: {
		d: "M7 2.5h10V4a1.5 1.5 0 0 0 1.5 1.5H21V11c0 5.5-4.5 8.5-9 10.5C7.5 19.5 3 16.500 3 11V5.5h2.5A1.5 1.5 0 0 0 7 4ZM12 6.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM7.5 17q4.5 3 9 0c-.5-2.5-2-3.5-4.5-3.5S8 14.5 7.5 17Z",
	},
	PlayTriangle: { d: "M5 5a2 2 0 0 1 3-1.73l12 7a2 2 0 0 1 0 3.46l-12 7A2 2 0 0 1 5 19Z" },
	Shop: {
		d: "M5.2 2h13.6L22 8.2a3.3 3.3 0 0 1-6.6.3 3.4 3.4 0 0 1-6.8 0 3.3 3.3 0 0 1-6.6-.3ZM4 13.4q2.4 1 4.6-.6 3.4 2.4 6.8 0 2.2 1.6 4.6.6V20a2 2 0 0 1-2 2h-3v-4.5a3 3 0 0 0-6 0V22H6a2 2 0 0 1-2-2Z",
	},
	CircleCheck: { d: `${disc}M5.8 12.4l1.8-1.8 2.8 2.8 6-6 1.8 1.8-7.8 7.8Z` },
	CircleX: {
		d: `${disc}M8.2 6.6 12 10.4l3.8-3.8 1.6 1.6-3.8 3.8 3.8 3.8-1.6 1.6-3.8-3.8-3.8 3.8-1.6-1.6 3.8-3.8-3.8-3.8Z`,
	},
	Play: { d: `${disc}M9 7.4v9.2l7.8-4.6Z` },
	Warning: {
		d: "M10.3 3.9a2 2 0 0 1 3.4 0l8.5 14.2a2 2 0 0 1-1.7 3H3.5a2 2 0 0 1-1.7-3ZM10.9 8.5v6h2.2v-6ZM12 16.2a1.35 1.35 0 1 0 0 2.7 1.35 1.35 0 0 0 0-2.7Z",
	},
	FileUp: {
		d: "M5 2h9.6L21 8.4V19a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V4a2 2 0 0 1 2-2ZM12 9 7.4 13.6h3.4V18h2.4v-4.4h3.4Z",
	},
	AppCommand: {
		d: "M4.5 3h4A1.5 1.5 0 0 1 10 4.5v4A1.5 1.5 0 0 1 8.5 10h-4A1.5 1.5 0 0 1 3 8.5v-4A1.5 1.5 0 0 1 4.5 3ZM15.5 3h4A1.5 1.5 0 0 1 21 4.5v4a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 14 8.5v-4A1.5 1.5 0 0 1 15.5 3ZM15.5 14h4a1.5 1.5 0 0 1 1.5 1.5v4a1.5 1.5 0 0 1-1.5 1.5h-4a1.5 1.5 0 0 1-1.5-1.5v-4a1.5 1.5 0 0 1 1.5-1.5ZM4.5 14h4a1.5 1.5 0 0 1 1.5 1.5v4A1.5 1.5 0 0 1 8.5 21h-4A1.5 1.5 0 0 1 3 19.5v-4A1.5 1.5 0 0 1 4.5 14Z",
	},
} as const;

export type IconName = keyof typeof SHAPES;

export function Icon({
	name,
	size,
	color = "currentColor",
	style,
	label,
}: {
	name: IconName;
	size?: number;
	color?: string;
	style?: React.CSSProperties;
	/** Accessible name; icons without one are decorative. */
	label?: string;
}) {
	const shape: { d: string; width?: number } = SHAPES[name];
	return (
		<svg
			aria-hidden={label ? undefined : true}
			aria-label={label}
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			style={{ display: "block", flexShrink: 0, ...style }}
		>
			{shape.width ? (
				<path
					d={shape.d}
					stroke={color}
					strokeWidth={shape.width}
					strokeLinecap="round"
					strokeLinejoin="round"
				/>
			) : (
				<path d={shape.d} fill={color} fillRule="evenodd" clipRule="evenodd" />
			)}
		</svg>
	);
}

/** The poll radio button: a ring, plus a dot in the brand color when selected. */
export function Radio({
	size,
	selected,
	ring,
	dot,
}: {
	size: number;
	selected: boolean;
	ring: string;
	dot: string;
}) {
	return (
		<svg aria-hidden width={size} height={size} viewBox="0 0 24 24" style={{ flexShrink: 0 }}>
			<circle cx="12" cy="12" r="9" fill="none" stroke={ring} strokeWidth={2} />
			{selected && <circle cx="12" cy="12" r="5" fill={dot} />}
		</svg>
	);
}
