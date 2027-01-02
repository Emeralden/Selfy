import type { ReactNode } from "react";

type FieldWrapperProps = {
  label: string;
  htmlFor?: string;
  error?: string;
  children: ReactNode;
};

export default function FieldWrapper({
  label,
  htmlFor,
  error,
  children,
}: FieldWrapperProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={htmlFor}
        className="text-[11px] font-black uppercase tracking-widest text-on-surface-variant"
      >
        {label}
      </label>
      {children}
      {error && (
        <span className="text-[10px] font-bold text-appeal">{error}</span>
      )}
    </div>
  );
}
