import type { ChangeEvent } from "react";

interface SliderProps {
	className?: string;
	max: number;
	min: number;
	name?: string;
	onChange: (event: ChangeEvent<HTMLInputElement>) => void;
	step?: number;
	value: number;
}

/**
 * A range input in the house style: a dithered track that fills with ink up
 * to a square handle. The fill is passed to CSS as --fill, from 0 to 1.
 */
export const Slider = ({
	className,
	max,
	min,
	name,
	onChange,
	step,
	value,
}: SliderProps) => {
	const fill = max > min ? (value - min) / (max - min) : 0;
	return (
		<input
			className={`slider ${className ?? ""}`}
			max={max}
			min={min}
			name={name}
			onChange={onChange}
			step={step}
			style={{ "--fill": fill } as React.CSSProperties}
			type="range"
			value={value}
		/>
	);
};
