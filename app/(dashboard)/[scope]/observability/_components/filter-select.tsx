"use client"

import { SelectField } from "@/components/kit/controls"

/**
 * 28px filter select named by `label` for assistive technology. With
 * `allLabel` the empty option reads as that placeholder ("All statuses") and
 * the others read bare; without it every option reads "{label}: {option}" so
 * the control names itself.
 */
export function FilterSelect({
  label,
  value,
  options,
  onChange,
  allLabel,
  className,
}: {
  label: string
  value: string
  options: Array<{ label: string; value: string }>
  onChange: (value: string) => void
  allLabel?: string
  className?: string
}) {
  return (
    <SelectField label={label} value={value} className={className} onChange={(e) => onChange(e.target.value)}>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {allLabel === undefined ? `${label}: ${option.label}` : option.value === "" ? allLabel : option.label}
        </option>
      ))}
    </SelectField>
  )
}
