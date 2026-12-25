import { Icon, type IconName } from "./chrome/Icon.js";

/** Icons for Components V2 and modals, laid out inline like text. */
interface IconProps {
	size?: number;
	color?: string;
}

function inline(name: IconName, defaultSize: number) {
	return function InlineIcon({ size = defaultSize, color }: IconProps) {
		return (
			<Icon
				name={name}
				size={size}
				{...(color ? { color } : {})}
				style={{ display: "inline", flexShrink: 1 }}
			/>
		);
	};
}

export const CloseIcon = inline("XSmall", 24);
export const ChevronLargeDownIcon = inline("ChevronLargeDown", 20);
export const MoreHorizontalIcon = inline("MoreHorizontal", 18);
export const LinkExternalIcon = inline("LinkExternal", 20);
export const CircleXIcon = inline("CircleX", 16);
export const ImageWarningIcon = inline("ImageWarning", 32);
export const PlayIcon = inline("PlayTriangle", 24);
export const WarningIcon = inline("Warning", 16);
export const CheckIcon = inline("Check", 14);
export const FileUpIcon = inline("FileUp", 20);
