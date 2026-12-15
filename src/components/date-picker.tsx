import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { PixelIcon } from "#/components/pixel-icon";
import { usePopover } from "#/components/use-popover";
import {
	addDays,
	addMonths,
	clampDate,
	endOfMonth,
	endOfWeek,
	formatLongDate,
	formatShortDate,
	inRange,
	monthGrid,
	monthTitle,
	sameMonth,
	startOfMonth,
	startOfWeek,
	todayIso,
	WEEKDAYS,
} from "#/lib/calendar";

interface DatePickerProps {
	className?: string;
	/** Help text under the control */
	description?: ReactNode;
	label: ReactNode;
	/** Latest day that can be picked, as YYYY-MM-DD */
	max?: string;
	/** Earliest day that can be picked, as YYYY-MM-DD */
	min?: string;
	/** Sends the date with the surrounding form under this name */
	name?: string;
	onChange: (iso: string) => void;
	/** YYYY-MM-DD */
	value: string;
}

const WEEK = 7;
const YEAR = 12;

/** Arrow keys and friends inside the grid, per the WAI-ARIA date picker */
const GRID_KEYS = new Map<string, (iso: string, shift: boolean) => string>([
	["ArrowLeft", (iso) => addDays(iso, -1)],
	["ArrowRight", (iso) => addDays(iso, 1)],
	["ArrowUp", (iso) => addDays(iso, -WEEK)],
	["ArrowDown", (iso) => addDays(iso, WEEK)],
	["Home", (iso) => startOfWeek(iso)],
	["End", (iso) => endOfWeek(iso)],
	["PageUp", (iso, shift) => addMonths(iso, shift ? -YEAR : -1)],
	["PageDown", (iso, shift) => addMonths(iso, shift ? YEAR : 1)],
]);

/** The date a click landed on, from anywhere inside the grid. */
const clickedDate = (event: MouseEvent): string | undefined => {
	const day =
		event.target instanceof Element
			? event.target.closest<HTMLButtonElement>("button[data-date]")
			: null;
	return day && !day.disabled ? day.dataset.date : undefined;
};

/**
 * A date field that opens a month calendar, in the house style. The grid
 * follows the WAI-ARIA date picker dialog: arrows move by day and week,
 * Page Up and Down by month (with Shift, by year), Escape closes.
 */
export const DatePicker = ({
	className,
	description,
	label,
	max,
	min,
	name,
	onChange,
	value,
}: DatePickerProps) => {
	const id = useId();
	const rootRef = useRef<HTMLDivElement>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const popoverRef = useRef<HTMLDivElement>(null);
	const gridRef = useRef<HTMLTableElement>(null);
	/** Set when the focused day changed from the keyboard and should take focus */
	const pullFocus = useRef(false);
	const [open, setOpen] = useState(false);
	const [focused, setFocused] = useState(value);

	const close = useCallback(() => setOpen(false), []);
	const placement = usePopover({
		anchorRef: triggerRef,
		onDismiss: close,
		open,
		popoverRef,
		rootRef,
	});

	const today = todayIso();
	const canGoBack = !min || endOfMonth(addMonths(focused, -1)) >= min;
	const canGoOn = !max || startOfMonth(addMonths(focused, 1)) <= max;
	const shortcuts = [
		{ date: today, label: "Today" },
		{ date: addDays(today, -1), label: "Yesterday" },
	].filter((s) => inRange(s.date, min, max));

	const focusDay = (iso: string) => {
		pullFocus.current = true;
		setFocused(clampDate(iso, min, max));
	};

	const pick = (iso: string) => {
		setOpen(false);
		triggerRef.current?.focus();
		if (iso !== value) {
			onChange(iso);
		}
	};

	useEffect(() => {
		if (!(open && pullFocus.current)) {
			return;
		}
		pullFocus.current = false;
		gridRef.current
			?.querySelector<HTMLButtonElement>(`[data-date="${focused}"]`)
			?.focus();
	}, [open, focused]);

	const onTriggerClick = () => {
		if (open) {
			close();
			return;
		}
		focusDay(value);
		setOpen(true);
	};

	const onTriggerKeyDown = (event: KeyboardEvent) => {
		if (!open && event.key === "ArrowDown") {
			event.preventDefault();
			focusDay(value);
			setOpen(true);
		}
	};

	const onGridKeyDown = (event: KeyboardEvent) => {
		const move = GRID_KEYS.get(event.key);
		if (move) {
			event.preventDefault();
			focusDay(move(focused, event.shiftKey));
		}
	};

	const onGridClick = (event: MouseEvent) => {
		const date = clickedDate(event);
		if (date) {
			pick(date);
		}
	};

	const onShortcut = (event: MouseEvent<HTMLButtonElement>) => {
		const { date } = event.currentTarget.dataset;
		if (date) {
			pick(date);
		}
	};

	const onPrevMonth = () =>
		setFocused(clampDate(addMonths(focused, -1), min, max));
	const onNextMonth = () =>
		setFocused(clampDate(addMonths(focused, 1), min, max));

	const triggerId = `${id}-trigger`;
	const labelId = `${id}-label`;
	const valueId = `${id}-value`;
	const titleId = `${id}-title`;
	const dialogId = `${id}-dialog`;

	return (
		<div className={`field ${className ?? ""}`} ref={rootRef}>
			<label htmlFor={triggerId} id={labelId}>
				{label}
			</label>
			<div className="relative">
				<button
					aria-controls={open ? dialogId : undefined}
					aria-expanded={open}
					aria-haspopup="dialog"
					aria-labelledby={`${labelId} ${valueId}`}
					className="control"
					id={triggerId}
					onClick={onTriggerClick}
					onKeyDown={onTriggerKeyDown}
					ref={triggerRef}
					type="button"
				>
					<span className="truncate tabular-nums" id={valueId}>
						{formatShortDate(value)}
					</span>
					<PixelIcon name="calendar" size={18} />
				</button>
				{open ? (
					<div
						aria-labelledby={titleId}
						className="popover"
						data-align={placement.align}
						data-side={placement.side}
						id={dialogId}
						ref={popoverRef}
						// oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a non-modal popover placed by .popover; <dialog>'s built-in centring and styles would fight that
						role="dialog"
					>
						<div className="calendar">
							<div className="calendar-head">
								<button
									aria-label="Previous month"
									className="calendar-nav"
									disabled={!canGoBack}
									onClick={onPrevMonth}
									type="button"
								>
									<PixelIcon name="chevron-left" />
								</button>
								<h2 aria-live="polite" className="calendar-title" id={titleId}>
									{monthTitle(focused)}
								</h2>
								<button
									aria-label="Next month"
									className="calendar-nav"
									disabled={!canGoOn}
									onClick={onNextMonth}
									type="button"
								>
									<PixelIcon name="chevron-right" />
								</button>
							</div>
							<table
								aria-labelledby={titleId}
								className="calendar-grid"
								onClick={onGridClick}
								onKeyDown={onGridKeyDown}
								ref={gridRef}
								// oxlint-disable-next-line jsx-a11y/no-noninteractive-element-to-interactive-role -- the WAI-ARIA date picker is a table with the grid role, so screen readers pass the arrow keys through
								role="grid"
							>
								<thead>
									<tr>
										{WEEKDAYS.map((day) => (
											<th abbr={day.long} key={day.long} scope="col">
												{day.short}
											</th>
										))}
									</tr>
								</thead>
								<tbody>
									{monthGrid(focused).map((week) => (
										<tr key={week[0]}>
											{week.map((day) => (
												<td aria-selected={day === value} key={day}>
													<button
														aria-current={day === today ? "date" : undefined}
														aria-label={formatLongDate(day)}
														className="calendar-day"
														data-date={day}
														data-outside={
															sameMonth(day, focused) ? undefined : ""
														}
														disabled={!inRange(day, min, max)}
														tabIndex={day === focused ? 0 : -1}
														type="button"
													>
														{Number(day.slice(8))}
													</button>
												</td>
											))}
										</tr>
									))}
								</tbody>
							</table>
							{shortcuts.length > 0 ? (
								<div className="calendar-foot">
									{shortcuts.map((s) => (
										<button
											className="calendar-shortcut"
											data-date={s.date}
											key={s.label}
											onClick={onShortcut}
											type="button"
										>
											{s.label}
										</button>
									))}
								</div>
							) : null}
						</div>
					</div>
				) : null}
			</div>
			{name === undefined ? null : (
				<input name={name} type="hidden" value={value} />
			)}
			{description === undefined ? null : (
				<span className="field-hint">{description}</span>
			)}
		</div>
	);
};
