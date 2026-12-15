import type { ChangeEvent, ReactNode } from "react";

import { PixelIcon } from "#/components/pixel-icon";

interface CheckboxProps {
	checked: boolean;
	children: ReactNode;
	className?: string;
	name?: string;
	onChange: (checked: boolean) => void;
}

/** A square checkbox in the house style. The native input stays underneath. */
export const Checkbox = ({
	checked,
	children,
	className,
	name,
	onChange,
}: CheckboxProps) => {
	const onInput = (event: ChangeEvent<HTMLInputElement>) =>
		onChange(event.currentTarget.checked);

	return (
		<label className={`check ${className ?? ""}`}>
			<input
				checked={checked}
				className="sr-only"
				name={name}
				onChange={onInput}
				type="checkbox"
			/>
			<span aria-hidden className="check-box">
				<PixelIcon name="check" />
			</span>
			{children}
		</label>
	);
};
