export interface MonthRow {
	count: number;
	energyWh: number;
	/** YYYY-MM */
	month: string;
}

/** "2025-03" -> "Mar 25" */
export function monthLabel(ym: string): string {
	const [y, m] = ym.split("-").map(Number);
	return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en", {
		month: "short",
		year: "2-digit",
		timeZone: "UTC",
	});
}

/** The month before a YYYY-MM key. */
export function previousMonth(ym: string): string {
	const [y, m] = ym.split("-").map(Number);
	return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

const monthKey = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;

const emptyMonth = (month: string): MonthRow => ({
	month,
	energyWh: 0,
	count: 0,
});

/**
 * Inserts zero-value months so gaps in usage show as gaps on a timeline.
 * Rows must be sorted by month. `until` extends the range to a later month.
 */
export function fillMonths(rows: MonthRow[], until?: string): MonthRow[] {
	if (rows.length === 0) {
		return [];
	}
	const byMonth = new Map(rows.map((r) => [r.month, r]));
	const lastRow = (rows.at(-1) as MonthRow).month;
	const last = until && until > lastRow ? until : lastRow;
	const out: MonthRow[] = [];
	let [y, m] = rows[0].month.split("-").map(Number);
	let key = monthKey(y, m);
	out.push(byMonth.get(key) ?? emptyMonth(key));
	while (key < last) {
		m += 1;
		if (m > 12) {
			m = 1;
			y += 1;
		}
		key = monthKey(y, m);
		out.push(byMonth.get(key) ?? emptyMonth(key));
	}
	return out;
}
