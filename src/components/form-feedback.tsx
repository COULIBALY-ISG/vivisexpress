import { cloneElement, type ReactElement, type ReactNode } from "react";
import { Check } from "lucide-react";

type FieldControlProps = {
  id?: string | undefined;
  className?: string | undefined;
  required?: boolean | undefined;
  "aria-invalid"?: boolean | undefined;
  "aria-describedby"?: string | undefined;
  "data-validation-state"?: "idle" | "invalid" | "valid" | undefined;
};

type FormFieldFeedbackProps = {
  id: string;
  label: ReactNode;
  value: string | number | boolean | null | undefined;
  required?: boolean;
  error?: string | undefined;
  valid?: boolean | undefined;
  children: ReactElement<FieldControlProps>;
};

function hasValue(value: FormFieldFeedbackProps["value"]) {
  if (typeof value === "boolean") return value;
  return value !== null && value !== undefined && String(value).trim().length > 0;
}

export function FormFieldFeedback({
  id,
  label,
  value,
  required = false,
  error,
  valid,
  children,
}: FormFieldFeedbackProps) {
  const filled = hasValue(value);
  const isValid = valid ?? (filled && !error);
  const state = error ? "invalid" : isValid ? "valid" : "idle";
  const errorId = `${id}-error`;
  const existingDescription = children.props["aria-describedby"];
  const describedBy = [existingDescription, error ? errorId : null].filter(Boolean).join(" ") || undefined;
  const control = cloneElement(children, {
    id: children.props.id ?? id,
    "aria-invalid": error ? true : children.props["aria-invalid"],
    "aria-describedby": describedBy,
    "data-validation-state": state,
    className: `${children.props.className ?? ""} vivis-form-control`,
  });

  return (
    <div className="vivis-form-field" data-field-state={state}>
      <div className="vivis-form-label-row">
        <label htmlFor={id} className="vivis-form-label">{label}</label>
        {required && !filled && <span className="vivis-required-badge">Requis</span>}
      </div>
      <div className="vivis-form-control-wrap">
        {control}
        {isValid && <Check aria-hidden="true" className="vivis-valid-check" />}
      </div>
      {error && <p id={errorId} role="alert" className="vivis-field-error">{error}</p>}
    </div>
  );
}

export type FormValidationIssue = { id: string; label: string; message?: string | undefined };

export function focusFirstInvalidField(issues: FormValidationIssue[]) {
  if (typeof document === "undefined" || issues.length === 0) return;
  const first = issues.map((issue) => document.getElementById(issue.id)).find((element) => element instanceof HTMLElement);
  if (!(first instanceof HTMLElement)) return;
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  first.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "center" });
  window.requestAnimationFrame(() => first.focus({ preventScroll: true }));
}

export function FormValidationSummary({
  issues,
  title = "À compléter",
}: {
  issues: FormValidationIssue[];
  title?: string;
}) {
  if (issues.length === 0) return null;
  return (
    <div className="vivis-validation-summary" role="status" aria-live="polite">
      <strong>{title} :</strong>{" "}
      {issues.map((issue) => issue.label).join(", ")}
    </div>
  );
}
