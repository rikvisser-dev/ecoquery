import { estimateEnergyWh, formatEnergy } from "#/lib/impact";

/** A budget is shared out over a month of this many days */
const DAYS_PER_MONTH = 30;

/** The kind of use a budget is explained in, as the one most people know */
const YARDSTICK = "text-standard";

/** Fixed, so the server and the browser write numbers alike */
const LOCALE = "en-GB";

const prompts = (count: number): string =>
	`${count.toLocaleString(LOCALE)} standard chat ${count === 1 ? "prompt" : "prompts"}`;

const allowance = (budgetWh: number, promptWh: number): string => {
	const perMonth = budgetWh / promptWh;
	const perDay = perMonth / DAYS_PER_MONTH;
	if (perDay >= 1) {
		return `about ${prompts(Math.round(perDay))} a day`;
	}
	if (perMonth >= 1) {
		return `about ${prompts(Math.round(perMonth))} a month`;
	}
	return "less than one standard chat prompt a month";
};

/**
 * What a monthly energy budget allows, in standard chat prompts counted as
 * logged usage counts them, training share included: so many a day, or so
 * many a month when that comes to less than one a day.
 */
export const describeBudget = (budgetWh: number): string => {
	const promptWh = estimateEnergyWh(YARDSTICK, 1);
	return `${formatEnergy(budgetWh)} a month is ${allowance(budgetWh, promptWh)}, at ${formatEnergy(promptWh)} each, training share included.`;
};

/** The budget box's text as a budget: null when empty, NaN when not a number */
export const budgetFrom = (text: string): number | null =>
	text.trim() === "" ? null : Number(text);

/** Whether a budget from the box can be saved: none at all, or more than 0 Wh */
export const isValidBudget = (budget: number | null): boolean =>
	budget === null || budget > 0;
