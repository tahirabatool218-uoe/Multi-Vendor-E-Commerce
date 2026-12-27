import type { ChangeEventHandler, HTMLInputTypeAttribute } from "react";

type TextFieldProps = {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: ChangeEventHandler<HTMLInputElement | HTMLTextAreaElement>;
  error?: string;
  multiline?: boolean;
  type?: HTMLInputTypeAttribute;
  autoComplete?: string;
  maxLength?: number;
};

/** Labelled input or textarea with an accessible error message. */
export default function TextField({ label, error, multiline = false, type = "text", ...props }: TextFieldProps) {
  const commonProps = {
    ...props,
    className: "input",
    "aria-invalid": Boolean(error),
    "aria-describedby": error ? `${props.id}-error` : undefined,
  };

  return (
    <div className="field">
      <label className="field__label" htmlFor={props.id}>
        {label}
      </label>
      {multiline ? <textarea {...commonProps} rows={3} /> : <input {...commonProps} type={type} />}
      {error && (
        <p className="field__error" id={`${props.id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}
