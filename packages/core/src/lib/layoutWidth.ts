/** Padding and border a container takes from the width of what it holds: 16px + 1px on each side. */
const CONTAINER_INSET = 34;

/**
 * The client's test for responsive thumbnail sizes: the message is wider than 480px and at least
 * 440px remain inside its containers. A message without a fixed width counts as wide.
 */
export function isWideLayout(messageWidth: number | undefined, inContainer: boolean): boolean {
	if (messageWidth === undefined) return true;
	return messageWidth > 480 && messageWidth - (inContainer ? CONTAINER_INSET : 0) >= 440;
}

/** Widest a Components V2 row gets in the client. */
export const MAX_ROW_WIDTH = 600;

/** The most width a row can take, in the message or inside a container. */
export function maxRowWidth(messageWidth: number | undefined, inContainer: boolean): number {
	return (
		Math.min(messageWidth ?? MAX_ROW_WIDTH, MAX_ROW_WIDTH) - (inContainer ? CONTAINER_INSET : 0)
	);
}
