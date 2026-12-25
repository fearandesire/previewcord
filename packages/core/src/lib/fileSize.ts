const UNITS = ["KB", "MB", "GB", "TB"];

/** Formats a byte count the way the client labels attachments: "1023 bytes", "242.49 KB", "10.00 MB". */
export function formatFileSize(bytes: number): string {
	if (!Number.isFinite(bytes) || bytes < 0) return "0 bytes";
	if (bytes < 1024) return `${Math.round(bytes)} bytes`;
	let value = bytes / 1024;
	let unit = 0;
	while (value >= 1024 && unit < UNITS.length - 1) {
		value /= 1024;
		unit++;
	}
	return `${value.toFixed(2)} ${UNITS[unit]}`;
}
