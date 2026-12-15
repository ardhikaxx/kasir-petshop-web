"use client";

import type { InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & {
  value: number | string;
  onChange: (e: { target: { value: string } }) => void;
};

/** Input nominal dengan pemisah ribuan (5.000). onChange mengirim angka murni (string digit). */
export default function CurrencyInput({ value, onChange, ...rest }: Props) {
  const digits = String(value ?? "").replace(/\D/g, "");
  const display = digits === "" ? "" : Number(digits).toLocaleString("id-ID");
  return (
    <input
      {...rest}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={display}
      onFocus={(e) => {
        const el = e.currentTarget;
        setTimeout(() => el.select(), 0);
        rest.onFocus?.(e);
      }}
      onChange={(e) => onChange({ target: { value: e.target.value.replace(/\D/g, "") } })}
    />
  );
}
