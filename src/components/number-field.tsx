import type { ChangeEvent, MouseEvent, PointerEvent, ReactNode } from "react";
import { useCallback, useEffect, useId, useRef } from "react";

import { PixelIcon } from "#/components/pixel-icon";

interface NumberFieldProps {
	className?: string;
	/** Help text under the control */
	description?: ReactNode;
	/** Accept whole numbers only */
	integer?: boolean;
	label: ReactNode;
	max?: number;
	min?: number;
	name?: string;
	/** Gets the text in the box, which may be empty or half typed */
	onChange: (text: string) => void;
	placeholder?: string;
	required?: boolean;
	/** How far one press of − or + moves the value */
	step?: number;
	value: string;
}

/** Holding − or + repeats after this long, then speeds up to the fastest rate */
const HOLD_DELAY_MS = 420;
const HOLD_FASTEST_MS = 40;
const HOLD_SPEEDUP = 0.82;
/** Rounds away float noise such as 0.1 + 0.2 */
const PRECISION = 1e6;

type Direction = 1 | -1;

const directionOf = (button: HTMLButtonElement): Direction =>
	button.dataset.direction === "down" ? -1 : 1;

/**
 * A number box between − and + buttons, in the house style. The buttons
 * repeat while held. They stay out of the tab order: in the box, the arrow
 * keys already step the value.
 */
export const NumberField = ({
	className,
	description,
	integer = false,
	label,
	max,
	min,
	name,
	onChange,
	placeholder,
	required,
	step = 1,
	value,
}: NumberFieldProps) => {
	const id = useId();
	const timer = useRef<number | undefined>(undefined);
	const current = Number(value) || 0;
	const atMin = min !== undefined && current <= min;
	const atMax = max !== undefined && current >= max;

	const clamp = (n: number): number => {
		const rounded = Math.round(n * PRECISION) / PRECISION;
		return Math.min(
			Math.max(rounded, min ?? Number.NEGATIVE_INFINITY),
			max ?? Number.POSITIVE_INFINITY
		);
	};

	const stopHold = useCallback(() => {
		window.clearTimeout(timer.current);
		timer.current = undefined;
	}, []);
	useEffect(() => stopHold, [stopHold]);

	const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
		if (event.button !== 0) {
			return;
		}
		const direction = directionOf(event.currentTarget);
		let held = current;
		const tick = (delay: number) => {
			const next = clamp(held + direction * step);
			if (next === held) {
				stopHold();
				return;
			}
			held = next;
			onChange(String(next));
			timer.current = window.setTimeout(
				() => tick(Math.max(delay * HOLD_SPEEDUP, HOLD_FASTEST_MS)),
				delay
			);
		};
		stopHold();
		tick(HOLD_DELAY_MS);
	};

	// Screen readers and switch access click without pressing a pointer
	const onClick = (event: MouseEvent<HTMLButtonElement>) => {
		if (event.detail === 0) {
			onChange(
				String(clamp(current + directionOf(event.currentTarget) * step))
			);
		}
	};

	const onInput = (event: ChangeEvent<HTMLInputElement>) =>
		onChange(event.currentTarget.value);

	const inputId = `${id}-input`;

	return (
		<div className={`field ${className ?? ""}`}>
			<label htmlFor={inputId}>{label}</label>
			<div className="stepper">
				<button
					aria-controls={inputId}
					aria-label="Decrease"
					data-direction="down"
					disabled={atMin}
					onClick={onClick}
					onPointerCancel={stopHold}
					onPointerDown={onPointerDown}
					onPointerLeave={stopHold}
					onPointerUp={stopHold}
					tabIndex={-1}
					type="button"
				>
					<PixelIcon name="minus" />
				</button>
				<input
					id={inputId}
					inputMode={integer ? "numeric" : "decimal"}
					max={max}
					min={min}
					name={name}
					onChange={onInput}
					placeholder={placeholder}
					required={required}
					step={integer ? 1 : "any"}
					type="number"
					value={value}
				/>
				<button
					aria-controls={inputId}
					aria-label="Increase"
					data-direction="up"
					disabled={atMax}
					onClick={onClick}
					onPointerCancel={stopHold}
					onPointerDown={onPointerDown}
					onPointerLeave={stopHold}
					onPointerUp={stopHold}
					tabIndex={-1}
					type="button"
				>
					<PixelIcon name="plus" />
				</button>
			</div>
			{description === undefined ? null : (
				<span className="field-hint">{description}</span>
			)}
		</div>
	);
};
