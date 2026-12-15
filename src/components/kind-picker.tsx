import { useCallback } from "react";

import { PixelIcon } from "#/components/pixel-icon";
import type { InteractionKind } from "#/lib/impact";
import { formatEnergy, INTERACTION_TYPES, totalWhPerUnit } from "#/lib/impact";

/** Radio list for choosing an interaction type, showing each one's energy. */
export const KindPicker = ({
	name,
	legend,
	value,
	onChange,
}: {
	name: string;
	legend: string;
	value: InteractionKind;
	onChange: (kind: InteractionKind) => void;
}) => {
	const pick = useCallback(
		(e: React.ChangeEvent<HTMLInputElement>) => {
			onChange(e.currentTarget.value as InteractionKind);
		},
		[onChange]
	);

	return (
		<fieldset className="m-0 min-w-0 border-0 p-0">
			<legend className="mb-2 p-0 text-[10.5px] tracking-[0.14em] uppercase">
				{legend}
			</legend>
			<div className="grid border-2">
				{Object.entries(INTERACTION_TYPES).map(([key, t]) => (
					<label
						className="bg-card hover:bg-shade has-[:checked]:bg-ink has-[:checked]:text-paper has-[:focus-visible]:outline-stamp flex cursor-pointer items-center gap-3 border-b-2 px-3 py-2.5 last:border-b-0 has-[:focus-visible]:outline-3"
						key={key}
					>
						<input
							checked={value === key}
							className="sr-only"
							name={name}
							onChange={pick}
							type="radio"
							value={key}
						/>
						<PixelIcon name={key as InteractionKind} size={22} />
						<span className="min-w-0 flex-1">
							<span className="block font-bold">{t.label}</span>
							<span className="block text-[11px] opacity-75">
								{t.description}
							</span>
						</span>
						<span className="shrink-0 text-[11px] tabular-nums">
							{formatEnergy(totalWhPerUnit(key))}
						</span>
					</label>
				))}
			</div>
		</fieldset>
	);
};
