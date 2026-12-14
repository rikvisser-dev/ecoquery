import { PixelIcon } from "#/components/pixel-icon";
import {
	formatEnergy,
	INTERACTION_TYPES,
	type InteractionKind,
	totalWhPerUnit,
} from "#/lib/impact";

/** Radio list for choosing an interaction type, showing each one's energy. */
export function KindPicker({
	name,
	legend,
	value,
	onChange,
}: {
	name: string;
	legend: string;
	value: InteractionKind;
	onChange: (kind: InteractionKind) => void;
}) {
	return (
		<fieldset className="m-0 min-w-0 border-0 p-0">
			<legend className="mb-2 p-0 text-[10.5px] tracking-[0.14em] uppercase">
				{legend}
			</legend>
			<div className="grid border-2">
				{Object.entries(INTERACTION_TYPES).map(([key, t]) => (
					<label
						key={key}
						className="flex cursor-pointer items-center gap-3 border-b-2 bg-card px-3 py-2.5 last:border-b-0 hover:bg-shade has-[:checked]:bg-ink has-[:checked]:text-paper has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-stamp"
					>
						<input
							type="radio"
							name={name}
							value={key}
							checked={value === key}
							onChange={() => onChange(key as InteractionKind)}
							className="sr-only"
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
}
