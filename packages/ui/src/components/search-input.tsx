"use client";

import { MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { cn } from "../lib/utils";
import { TextInput } from "./text-input";

export interface SearchInputProps {
  placeholder?: string;
  debounceMs?: number;
  className?: string;
  onDebouncedChange: (value: string) => void;
  /** Fires synchronously on every keystroke, before the debounce elapses. */
  onImmediateChange?: (value: string) => void;
}

export function SearchInput({
  placeholder = "Search…",
  debounceMs = 300,
  className,
  onDebouncedChange,
  onImmediateChange,
}: SearchInputProps) {
  const [value, setValue] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      onDebouncedChange(value);
    }, debounceMs);
    return () => clearTimeout(timer);
  }, [value, debounceMs, onDebouncedChange]);

  return (
    <div className={cn("relative", className)}>
      <MagnifyingGlassIcon
        size={16}
        aria-hidden
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-(--text-subtle)"
      />
      <TextInput
        value={value}
        onChange={(v) => {
          setValue(v);
          onImmediateChange?.(v);
        }}
        placeholder={placeholder}
        className="pl-9"
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            setValue("");
            onImmediateChange?.("");
            onDebouncedChange("");
          }}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-(--text-subtle) hover:text-(--text-secondary)"
          aria-label="Clear search"
        >
          <XIcon size={14} />
        </button>
      )}
    </div>
  );
}
