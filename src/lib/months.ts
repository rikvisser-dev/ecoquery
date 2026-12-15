export interface MonthRow {
	count: number;
	energyWh: number;
	/** YYYY-MM */
	month: string;
}

/** A YYYY-MM key as a UTC date on the 1st. */
const firstOfMonth = (ym: string): Date => {
	const [y, m] = ym.split("-").map(Number);
	return new Date(Date.UTC(y, m - 1, 1));
};

/** "2026-03" -> "March 2026", where "Mar 26" could be read as a day. */
export const monthName = (ym: string): string =>
	firstOfMonth(ym).toLocaleDateString("en", {
		month: "long",
		year: "numeric",
		timeZone: "UTC",
	});

/**
 * A short label for a chart axis: "Mar", or the year for January, so a run
 * of months shows where each year starts without a year on every label.
 */
export const monthTick = (ym: string): string => {
	const date = firstOfMonth(ym);
	return date.getUTCMonth() === 0
		? String(date.getUTCFullYear())
		: date.toLocaleDateString("en", { month: "short", timeZone: "UTC" });
};

/** How many days a YYYY-MM month has. */
export const daysInMonth = (ym: string): number => {
	const [y, m] = ym.split("-").map(Number);
	return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

/** The month before a YYYY-MM key. */
export const previousMonth = (ym: string): string => {
	const [y, m] = ym.split("-").map(Number);
	return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
};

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
export const fillMonths = (rows: MonthRow[], until?: string): MonthRow[] => {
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
};
