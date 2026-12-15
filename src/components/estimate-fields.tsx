import type { ChangeEvent } from "react";
import { useCallback, useId } from "react";

import { NumberField } from "#/components/number-field";
import { budgetFrom, describeBudget } from "#/lib/budget";
import type { GridKey } from "#/lib/impact";
import { GRID_KEYS, GRIDS, isGridKey } from "#/lib/impact";

/*
 * The two choices that change how a footprint is worked out, in Settings and
 * in the setup wizard.
 */

/** The dirtiest grid fills its bar; the others are drawn against it */
const MAX_G_PER_KWH = Math.max(...GRID_KEYS.map((key) => GRIDS[key].gPerKwh));

/** How far the budget's − and + buttons move it */
const BUDGET_STEP_WH = 10;

/** One carbon assumption, with a bar for how dirty its grid is. */
const GridOption = ({
	checked,
	grid,
	onChange,
}: {
	checked: boolean;
	grid: GridKey;
	onChange: (e: ChangeEvent<HTMLInputElement>) => void;
}) => {
	const { gPerKwh, label, note } = GRIDS[grid];
	return (
		<label className="bg-card hover:bg-shade has-[:checked]:bg-ink has-[:checked]:text-paper has-[:focus-visible]:outline-stamp flex cursor-pointer items-center gap-4 border-b-2 px-3 py-2.5 last:border-b-0 has-[:focus-visible]:outline-3">
			<input
				checked={checked}
				className="sr-only"
				name="grid"
				onChange={onChange}
				type="radio"
				value={grid}
			/>
			<span className="min-w-0 flex-1">
				<span className="block font-bold">{label}</span>
				<span className="block text-[11px] opacity-75">{note}</span>
			</span>
			<span className="grid shrink-0 justify-items-end gap-1.5">
				<span className="text-[11px] tabular-nums">{gPerKwh} g/kWh</span>
				<span aria-hidden className="block h-1.5 w-16 bg-current/20">
					<span
						className="block h-full bg-current"
						style={{ width: `${(gPerKwh / MAX_G_PER_KWH) * 100}%` }}
					/>
				</span>
			</span>
		</label>
	);
};

/** The carbon assumption: which grid the data centres are taken to run on. */
export const GridPicker = ({
	value,
	onChange,
}: {
	value: GridKey;
	onChange: (grid: GridKey) => void;
}) => {
	const hintId = useId();
	const pick = useCallback(
		(e: ChangeEvent<HTMLInputElement>) => {
			const next = e.currentTarget.value;
			if (isGridKey(next)) {
				onChange(next);
			}
		},
		[onChange]
	);

	return (
		<fieldset aria-describedby={hintId} className="m-0 min-w-0 border-0 p-0">
			<legend className="mb-1 p-0 text-[10.5px] tracking-[0.14em] uppercase">
				Carbon assumption
			</legend>
			<p className="text-ink-soft mt-0 mb-3 text-[11px]" id={hintId}>
				What counts is the grid feeding the data centre, not where you live, and
				providers rarely say. Pick the case you want to plan for.
			</p>
			<div className="grid border-2">
				{GRID_KEYS.map((key) => (
					<GridOption
						checked={value === key}
						grid={key}
						key={key}
						onChange={pick}
					/>
				))}
			</div>
		</fieldset>
	);
};

/** The optional monthly energy budget, with what it allows in prompts. */
export const BudgetField = ({
	value,
	onChange,
}: {
	/** The text in the box, which may be empty or half typed */
	value: string;
	onChange: (text: string) => void;
}) => {
	const budget = budgetFrom(value);
	return (
		<NumberField
			className="sm:max-w-sm"
			description={
				budget !== null && budget > 0
					? describeBudget(budget)
					: "Leave empty for no budget."
			}
			label="Monthly energy budget, in Wh (optional)"
			min={1}
			onChange={onChange}
			placeholder="e.g. 200"
			step={BUDGET_STEP_WH}
			value={value}
		/>
	);
};
