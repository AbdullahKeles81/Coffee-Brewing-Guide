import React, { useEffect, useState } from 'react';

export interface NumericInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    'type' | 'value' | 'onChange' | 'onBlur' | 'onFocus' | 'min' | 'max' | 'step'
  > {
  value: number;
  onCommit: (nextValue: number) => void;
  min?: number;
  max?: number;
  step?: number;
  integer?: boolean;
  fallbackValue?: number;
}

/**
 * Controlled `<input type="number">` wrapper that allows uninterrupted free typing
 * (e.g. clearing the field, typing exact multi-digit numbers like 42, or decimals like 12.5)
 * without mid-keystroke clamping or auto-rounding. Minimum/maximum bounds are enforced on blur.
 */
export function NumericInput({
  value,
  onCommit,
  min,
  max,
  step = 1,
  integer = false,
  fallbackValue,
  onKeyDown,
  ...rest
}: NumericInputProps) {
  const [draft, setDraft] = useState<string>(() =>
    Number.isFinite(value) ? String(value) : ''
  );
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!isFocused) {
      setDraft(Number.isFinite(value) ? String(value) : '');
    }
  }, [value, isFocused]);

  const normalizeValue = (raw: string): number => {
    const cleaned = raw.trim().replace(',', '.');
    const parsed = cleaned === '' ? NaN : Number(cleaned);
    let next = Number.isFinite(parsed)
      ? parsed
      : fallbackValue !== undefined
        ? fallbackValue
        : min !== undefined
          ? min
          : 0;

    if (integer) {
      next = Math.round(next);
    }
    if (min !== undefined && next < min) {
      next = min;
    }
    if (max !== undefined && next > max) {
      next = max;
    }
    return next;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setDraft(raw);

    const trimmed = raw.trim();
    if (trimmed === '' || trimmed === '-' || trimmed === '.' || trimmed.endsWith('.')) {
      return;
    }

    const parsed = Number(trimmed.replace(',', '.'));
    if (!Number.isFinite(parsed)) return;

    const candidate = integer ? Math.round(parsed) : parsed;
    const meetsMin = min === undefined || candidate >= min;
    const meetsMax = max === undefined || candidate <= max;
    if (meetsMin && meetsMax) {
      onCommit(candidate);
    }
  };

  const handleBlur = () => {
    setIsFocused(false);
    const normalized = normalizeValue(draft);
    setDraft(String(normalized));
    if (normalized !== value) {
      onCommit(normalized);
    }
  };

  const handleFocus = () => {
    setIsFocused(true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const normalized = normalizeValue(draft);
      setDraft(String(normalized));
      if (normalized !== value) {
        onCommit(normalized);
      }
    }
    onKeyDown?.(e);
  };

  return (
    <input
      {...rest}
      type="number"
      inputMode={integer ? 'numeric' : 'decimal'}
      min={min}
      max={max}
      step={step}
      value={draft}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
    />
  );
}
