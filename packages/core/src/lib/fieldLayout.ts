import type { APIEmbedField } from "discord-api-types/v10";

export type FieldRow = APIEmbedField[];

/** Groups embed fields into display rows — max 3 inline per row; non-inline always gets its own row. */
export function groupFields(fields: APIEmbedField[]): FieldRow[] {
	const rows: FieldRow[] = [];
	let currentRow: APIEmbedField[] = [];

	for (const field of fields) {
		if (!field.inline) {
			if (currentRow.length > 0) {
				rows.push(currentRow);
				currentRow = [];
			}
			rows.push([field]);
		} else {
			if (currentRow.length >= 3) {
				rows.push(currentRow);
				currentRow = [];
			}
			currentRow.push(field);
		}
	}

	if (currentRow.length > 0) {
		rows.push(currentRow);
	}

	return rows;
}
