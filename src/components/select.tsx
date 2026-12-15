import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { PixelIcon } from "#/components/pixel-icon";
import { usePopover } from "#/components/use-popover";
import { findTypeahead } from "#/lib/typeahead";

export interface SelectOption<T extends string = string> {
	/** Quieter text at the right of the option, such as a category */
	hint?: string;
	label: string;
	value: T;
}

interface SelectProps<T extends string> {
	className?: string;
	/** Help text under the control */
	description?: ReactNode;
	label: ReactNode;
	/** Sends the value with the surrounding form under this name */
	name?: string;
	onChange: (value: T) => void;
	options: readonly SelectOption<T>[];
	value: T;
}

const PAGE_STEP = 8;
/** Letters typed within this long of each other count as one search */
const TYPEAHEAD_PAUSE_MS = 700;

/**
 * A printable key starts or continues a search. Space only counts once a
 * search is under way; on its own it opens the list or picks an option.
 */
const isSearchKey = (event: KeyboardEvent, lastTypedAt: number): boolean => {
	const printable =
		event.key.length === 1 && !(event.ctrlKey || event.metaKey || event.altKey);
	const searching = Date.now() - lastTypedAt < TYPEAHEAD_PAUSE_MS;
	return printable && (event.key !== " " || searching);
};

/** Where a navigation key moves the highlight, or undefined for other keys. */
const targetIndex = (
	key: string,
	from: number,
	last: number
): number | undefined => {
	switch (key) {
		case "ArrowDown": {
			return Math.min(from + 1, last);
		}
		case "ArrowUp": {
			return Math.max(from - 1, 0);
		}
		case "PageDown": {
			return Math.min(from + PAGE_STEP, last);
		}
		case "PageUp": {
			return Math.max(from - PAGE_STEP, 0);
		}
		case "Home": {
			return 0;
		}
		case "End": {
			return last;
		}
		default: {
			return undefined;
		}
	}
};

/** The option under the pointer, from an event anywhere inside the list. */
const optionIndex = (event: MouseEvent): number | undefined => {
	const option =
		event.target instanceof Element
			? event.target.closest<HTMLElement>("[data-index]")
			: null;
	return option ? Number(option.dataset.index) : undefined;
};

/** Clicking the list must not take focus off the trigger. */
const keepFocus = (event: MouseEvent) => event.preventDefault();

/**
 * A dropdown in the house style, for choosing one of a short list. It
 * follows the WAI-ARIA select-only combobox pattern: focus stays on the
 * trigger, arrow keys move through the options, and typing jumps to a match.
 */
export const Select = <T extends string>({
	className,
	description,
	label,
	name,
	onChange,
	options,
	value,
}: SelectProps<T>) => {
	const id = useId();
	const rootRef = useRef<HTMLDivElement>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const popoverRef = useRef<HTMLDivElement>(null);
	const listRef = useRef<HTMLDivElement>(null);
	const typed = useRef({ at: 0, text: "" });
	const [open, setOpen] = useState(false);
	const [active, setActive] = useState(0);

	const selectedIndex = Math.max(
		options.findIndex((option) => option.value === value),
		0
	);

	const close = useCallback(() => setOpen(false), []);
	const placement = usePopover({
		anchorRef: triggerRef,
		onDismiss: close,
		open,
		popoverRef,
		rootRef,
	});

	const show = (index: number) => {
		setActive(index);
		setOpen(true);
	};

	const commit = (index: number) => {
		setOpen(false);
		const option = options[index];
		if (option && option.value !== value) {
			onChange(option.value);
		}
	};

	const search = (char: string) => {
		const now = Date.now();
		const text =
			now - typed.current.at > TYPEAHEAD_PAUSE_MS
				? char
				: typed.current.text + char;
		typed.current = { at: now, text };
		const match = findTypeahead(
			options.map((option) => option.label),
			text,
			open ? active : selectedIndex
		);
		if (match >= 0) {
			show(match);
		}
	};

	const moveHighlight = (event: KeyboardEvent) => {
		const next = targetIndex(
			event.key,
			open ? active : selectedIndex,
			options.length - 1
		);
		if (next === undefined) {
			return;
		}
		event.preventDefault();
		// Opening with an arrow shows the current choice before moving off it
		const arrow = event.key === "ArrowDown" || event.key === "ArrowUp";
		show(!open && arrow ? selectedIndex : next);
	};

	const onKeyDown = (event: KeyboardEvent) => {
		if (isSearchKey(event, typed.current.at)) {
			event.preventDefault();
			search(event.key);
			return;
		}
		if (event.key === "Enter" || event.key === " ") {
			event.preventDefault();
			if (open) {
				commit(active);
			} else {
				show(selectedIndex);
			}
			return;
		}
		// Escape is handled by usePopover
		if (open && event.key === "Tab") {
			close();
			return;
		}
		moveHighlight(event);
	};

	const onTriggerClick = () => {
		// Safari does not focus a clicked button, and the keys go to the trigger
		triggerRef.current?.focus();
		if (open) {
			close();
		} else {
			show(selectedIndex);
		}
	};

	const onListClick = (event: MouseEvent) => {
		const index = optionIndex(event);
		if (index !== undefined) {
			commit(index);
		}
	};

	const onListMouseMove = (event: MouseEvent) => {
		const index = optionIndex(event);
		if (index !== undefined && index !== active) {
			setActive(index);
		}
	};

	// Keep the highlighted option in view as it moves
	useEffect(() => {
		const list = listRef.current;
		const item = list?.children.item(active);
		if (!(open && list && item instanceof HTMLElement)) {
			return;
		}
		if (item.offsetTop < list.scrollTop) {
			list.scrollTop = item.offsetTop;
		} else if (
			item.offsetTop + item.offsetHeight >
			list.scrollTop + list.clientHeight
		) {
			list.scrollTop = item.offsetTop + item.offsetHeight - list.clientHeight;
		}
	}, [open, active]);

	const triggerId = `${id}-trigger`;
	const labelId = `${id}-label`;
	const listId = `${id}-list`;

	return (
		<div className={`field ${className ?? ""}`} ref={rootRef}>
			<label htmlFor={triggerId} id={labelId}>
				{label}
			</label>
			<div className="relative">
				<button
					aria-activedescendant={open ? `${id}-option-${active}` : undefined}
					aria-controls={open ? listId : undefined}
					aria-expanded={open}
					aria-haspopup="listbox"
					aria-labelledby={labelId}
					className="control"
					id={triggerId}
					onClick={onTriggerClick}
					onKeyDown={onKeyDown}
					ref={triggerRef}
					// oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a styled select following the WAI-ARIA select-only combobox pattern
					role="combobox"
					type="button"
				>
					<span className="truncate">{options[selectedIndex]?.label}</span>
					<PixelIcon className="control-chevron" name="chevron-down" />
				</button>
				{open ? (
					<div
						className="popover"
						data-align={placement.align}
						data-side={placement.side}
						ref={popoverRef}
					>
						<div
							aria-labelledby={labelId}
							className="menu"
							id={listId}
							onClick={onListClick}
							onKeyDown={onKeyDown}
							onMouseDown={keepFocus}
							onMouseMove={onListMouseMove}
							ref={listRef}
							// oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- the combobox's popup, from the same WAI-ARIA pattern
							role="listbox"
							tabIndex={-1}
						>
							{options.map((option, index) => (
								<div
									aria-selected={option.value === value}
									className="menu-option"
									data-active={index === active ? "" : undefined}
									data-index={index}
									id={`${id}-option-${index}`}
									key={option.value}
									// oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- options are highlighted through aria-activedescendant while focus stays on the trigger
									role="option"
								>
									<span aria-hidden className="menu-mark" />
									<span className="min-w-0 flex-1">{option.label}</span>
									{option.hint === undefined ? null : (
										<span className="menu-hint">{option.hint}</span>
									)}
								</div>
							))}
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
