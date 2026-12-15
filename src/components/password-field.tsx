import type { ReactNode, Ref } from "react";
import { useCallback, useId, useState } from "react";

/** A password input with a button that shows what was typed. */
export const PasswordField = ({
	label = "Password",
	autoComplete,
	hint,
	action,
	name = "password",
	onChange,
	ref,
}: {
	label?: string;
	autoComplete: "current-password" | "new-password";
	hint?: string;
	/**
	 * A link shown on the label's line, such as "Forgot password?". It comes
	 * after the input in the page, so the Tab key goes from email straight to
	 * the password.
	 */
	action?: ReactNode;
	/** The form field's name, for a form with more than one password */
	name?: string;
	/** Called as the password changes, to clear an earlier error */
	onChange?: () => void;
	/** The input itself */
	ref?: Ref<HTMLInputElement>;
}) => {
	const id = useId();
	const hintId = `${id}-hint`;
	const [shown, setShown] = useState(false);
	const toggle = useCallback(() => setShown((s) => !s), []);

	return (
		<div className="field password-field">
			<label htmlFor={id}>{label}</label>
			<span className="password">
				<input
					aria-describedby={hint ? hintId : undefined}
					autoComplete={autoComplete}
					id={id}
					minLength={8}
					name={name}
					onChange={onChange}
					ref={ref}
					required
					type={shown ? "text" : "password"}
				/>
				<button
					aria-controls={id}
					aria-label={shown ? "Hide password" : "Show password"}
					className="password-toggle"
					onClick={toggle}
					type="button"
				>
					{shown ? "Hide" : "Show"}
				</button>
			</span>
			{action ? <span className="password-action">{action}</span> : null}
			{hint ? (
				<span className="field-hint" id={hintId}>
					{hint}
				</span>
			) : null}
		</div>
	);
};
