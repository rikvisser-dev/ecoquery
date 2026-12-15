/**
 * Calendar arithmetic on ISO dates ("YYYY-MM-DD"). These are calendar days,
 * not instants, so the maths runs in UTC and time zones never shift a day.
 * Weeks start on Monday.
 */

const DAY_MS = 86_400_000;
const DAYS_PER_WEEK = 7;
const MONTHS_PER_YEAR = 12;
/** Six weeks fit every month, and keep the grid the same height as you page */
const GRID_WEEKS = 6;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u;

const MONTHS = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
] as const;

const WEEKDAY_NAMES = [
	"Monday",
	"Tuesday",
	"Wednesday",
	"Thursday",
	"Friday",
	"Saturday",
	"Sunday",
] as const;

/** Column headings for a month grid, Monday first. */
export const WEEKDAYS = WEEKDAY_NAMES.map((long) => ({
	long,
	short: long.slice(0, 2),
}));

const pad = (n: number): string => String(n).padStart(2, "0");

const toUtc = (iso: string): Date => new Date(`${iso}T00:00:00Z`);

const fromUtc = (date: Date): string => date.toISOString().slice(0, 10);

const parts = (iso: string): [number, number, number] => {
	const [y, m, d] = iso.split("-").map(Number);
	return [y, m, d];
};

/** True for a real calendar day in YYYY-MM-DD form (so not 2025-02-30). */
export const isIsoDate = (value: string): boolean =>
	ISO_DATE.test(value) &&
	!Number.isNaN(toUtc(value).getTime()) &&
	fromUtc(toUtc(value)) === value;

/** Today in the browser's own time zone, which is the day the user means. */
export const todayIso = (now: Date = new Date()): string =>
	`${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

export const addDays = (iso: string, days: number): string =>
	fromUtc(new Date(toUtc(iso).getTime() + days * DAY_MS));

const daysInMonth = (year: number, month: number): number =>
	new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Moves by whole months, keeping the day where it can: 31 Jan + 1 is 28 Feb. */
export const addMonths = (iso: string, months: number): string => {
	const [y, m, d] = parts(iso);
	const index = y * MONTHS_PER_YEAR + (m - 1) + months;
	const year = Math.floor(index / MONTHS_PER_YEAR);
	const month = (index % MONTHS_PER_YEAR) + 1;
	return `${year}-${pad(month)}-${pad(Math.min(d, daysInMonth(year, month)))}`;
};

/** 0 for Monday through 6 for Sunday. */
const weekdayIndex = (iso: string): number =>
	(toUtc(iso).getUTCDay() + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK;

export const startOfWeek = (iso: string): string =>
	addDays(iso, -weekdayIndex(iso));

export const endOfWeek = (iso: string): string =>
	addDays(startOfWeek(iso), DAYS_PER_WEEK - 1);

export const startOfMonth = (iso: string): string => `${iso.slice(0, 7)}-01`;

export const endOfMonth = (iso: string): string => {
	const [y, m] = parts(iso);
	return `${iso.slice(0, 7)}-${pad(daysInMonth(y, m))}`;
};

export const sameMonth = (a: string, b: string): boolean =>
	a.slice(0, 7) === b.slice(0, 7);

/** Six weeks of dates, Monday to Sunday, covering the month that holds `iso`. */
export const monthGrid = (iso: string): string[][] => {
	const first = startOfWeek(startOfMonth(iso));
	return Array.from({ length: GRID_WEEKS }, (_, week) =>
		Array.from({ length: DAYS_PER_WEEK }, (__, day) =>
			addDays(first, week * DAYS_PER_WEEK + day)
		)
	);
};

/** ISO dates sort as strings, so a range check is a string comparison. */
export const inRange = (iso: string, min?: string, max?: string): boolean =>
	!((min && iso < min) || (max && iso > max));

export const clampDate = (iso: string, min?: string, max?: string): string => {
	if (min && iso < min) {
		return min;
	}
	if (max && iso > max) {
		return max;
	}
	return iso;
};

/** "December 2026" */
export const monthTitle = (iso: string): string => {
	const [y, m] = parts(iso);
	return `${MONTHS[m - 1]} ${y}`;
};

/** "Tue 15 Dec 2026", for a control that has to stay narrow. */
export const formatShortDate = (iso: string): string => {
	const [y, m, d] = parts(iso);
	const weekday = WEEKDAY_NAMES[weekdayIndex(iso)].slice(0, 3);
	return `${weekday} ${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`;
};

/** "Tuesday 15 December 2026", for screen readers. */
export const formatLongDate = (iso: string): string => {
	const [y, m, d] = parts(iso);
	return `${WEEKDAY_NAMES[weekdayIndex(iso)]} ${d} ${MONTHS[m - 1]} ${y}`;
};
