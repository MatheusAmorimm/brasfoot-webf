"use client";

interface HoneypotFieldProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly name?: string;
}

/**
 * Invisible decoy field designed to catch automated bots.
 * Real users and assistive technologies never see or focus it.
 */
export function HoneypotField({
  value,
  onChange,
  name = "company_website",
}: HoneypotFieldProps) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0"
    >
      <label htmlFor={`hp-${name}`}>Não preencha este campo</label>
      <input
        id={`hp-${name}`}
        type="text"
        name={name}
        tabIndex={-1}
        autoComplete="new-password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

