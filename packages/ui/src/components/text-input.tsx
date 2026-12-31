import { cn } from "../lib/utils";

interface TextInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  type?: "text" | "email" | "password";
  required?: boolean;
  name?: string;
  id?: string;
  autoFocus?: boolean;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onBlur?: () => void;
  /** For password managers: "current-password", "new-password", "email"… */
  autoComplete?: string;
}

export function TextInput({
  value,
  onChange,
  placeholder,
  disabled,
  className,
  type = "text",
  required,
  name,
  id,
  autoFocus,
  onKeyDown,
  onBlur,
  autoComplete,
}: TextInputProps) {
  return (
    <input
      type={type}
      id={id}
      // biome-ignore lint/a11y/noAutofocus: focus first input in modal for keyboard UX
      autoFocus={autoFocus}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      onBlur={onBlur}
      placeholder={placeholder}
      disabled={disabled}
      required={required}
      name={name}
      autoComplete={autoComplete}
      className={cn(
        "h-11 w-full rounded-control bg-(--lift-150) lift-edge px-3 text-sm",
        "border-none outline-none ring-0 focus:outline-none focus:ring-0",
        "placeholder:text-(--text-subtle)",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
    />
  );
}
