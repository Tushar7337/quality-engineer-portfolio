import type { ChangeEvent } from "react";

export interface SelectOption {
  label: string;
  value: string;
}

interface SelectFieldProps {
  id: string;
  label: string;
  value: string;
  options: SelectOption[];
  testId: string;
  onChange: (value: string) => void;
}

export function SelectField({
  id,
  label,
  value,
  options,
  testId,
  onChange
}: SelectFieldProps) {
  function handleChange(event: ChangeEvent<HTMLSelectElement>): void {
    onChange(event.currentTarget.value);
  }

  return (
    <label className="component-field" htmlFor={id}>
      <span>{label}</span>
      <select id={id} value={value} onChange={handleChange} data-testid={testId}>
        {options.map((option) => (
          <option value={option.value} key={option.value}>{option.label}</option>
        ))}
      </select>
    </label>
  );
}
