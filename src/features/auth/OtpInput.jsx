import React, { useEffect, useRef } from 'react';

const OTP_LENGTH = 6;

export function emptyOtp() {
  return Array(OTP_LENGTH).fill('');
}

export default function OtpInput({
  value,
  onChange,
  onComplete,
  disabled = false,
  hasError = false,
  focusTrigger = 0,
  labelId,
}) {
  const inputsRef = useRef([]);
  const lastTriggerRef = useRef(0);

  useEffect(() => {
    if (focusTrigger > 0 && focusTrigger !== lastTriggerRef.current && !disabled) {
      lastTriggerRef.current = focusTrigger;
      inputsRef.current[0]?.focus();
    }
  }, [focusTrigger, disabled]);

  const focusBox = (index) => {
    const clamped = Math.max(0, Math.min(OTP_LENGTH - 1, index));
    inputsRef.current[clamped]?.focus();
  };

  const applyDigits = (startIndex, rawDigits) => {
    const digits = rawDigits.replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!digits) return;

    const next = [...value];
    const start = digits.length === OTP_LENGTH ? 0 : startIndex;
    for (let offset = 0; offset < digits.length && start + offset < OTP_LENGTH; offset += 1) {
      next[start + offset] = digits[offset];
    }

    onChange(next);
    const nextEmpty = next.findIndex((digit, idx) => idx >= start && !digit);
    const focusTarget =
      nextEmpty >= 0 ? nextEmpty : Math.min(start + digits.length, OTP_LENGTH - 1);
    focusBox(focusTarget);

    if (next.every((digit) => /^\d$/.test(digit))) {
      onComplete?.(next.join(''));
    }
  };

  const handleChange = (index, event) => {
    const raw = event.target.value;
    if (raw === '') {
      const next = [...value];
      next[index] = '';
      onChange(next);
      return;
    }

    const digits = raw.replace(/\D/g, '');
    if (!digits) return;

    if (digits.length > 1) {
      // Handle single-digit overwrite when a filled box receives a new digit,
      // while preserving full multi-digit OS autofill / fast typing.
      if (digits.length === 2 && value[index]) {
        const replacement = digits.startsWith(value[index]) ? digits[1] : digits[0];
        applyDigits(index, replacement);
        return;
      }
      applyDigits(index, digits);
      return;
    }

    applyDigits(index, digits);
  };

  const handleKeyDown = (index, event) => {
    if (event.key === 'Backspace') {
      event.preventDefault();
      const next = [...value];
      if (next[index]) {
        next[index] = '';
        onChange(next);
      } else if (index > 0) {
        next[index - 1] = '';
        onChange(next);
        focusBox(index - 1);
      }
    } else if (event.key === 'Delete') {
      event.preventDefault();
      const next = [...value];
      next[index] = '';
      onChange(next);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      focusBox(index - 1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      focusBox(index + 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusBox(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusBox(OTP_LENGTH - 1);
    }
  };

  const handlePaste = (index, event) => {
    event.preventDefault();
    const text = event.clipboardData?.getData('text') || '';
    const digits = text.replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (digits) applyDigits(index, digits);
  };

  return (
    <div
      className={'otp-grid' + (hasError ? ' has-error' : '')}
      role="group"
      aria-labelledby={labelId}
      aria-label={labelId ? undefined : '6-digit verification code'}
    >
      {Array.from({ length: OTP_LENGTH }, (_, index) => (
        <input
          key={index}
          ref={(el) => {
            inputsRef.current[index] = el;
          }}
          className="otp-input"
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={index === 0 ? OTP_LENGTH : 2}
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label={`Digit ${index + 1} of ${OTP_LENGTH}`}
          aria-invalid={hasError ? 'true' : undefined}
          disabled={disabled}
          value={value[index] || ''}
          onChange={(event) => handleChange(index, event)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={(event) => handlePaste(index, event)}
          onFocus={(event) => event.target.select()}
        />
      ))}
    </div>
  );
}
