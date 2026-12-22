import { cn } from "../lib/utils";

interface TextareaProps {
  value: string;
  onChange: (value: string) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  /** Commit-on-blur, mirroring TextInput. */
  onBlur?: () => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
  rows?: number;
}

export function Textarea({
  value,
  onChange,
  onKeyDown,
  onBlur,
  placeholder,
  disabled,
  className,
  id,
  rows = 3,
}: TextareaProps) {
  return (
    <textarea
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      onBlur={onBlur}
      placeholder={placeholder}
      disabled={disabled}
      rows={rows}
      className={cn(
        "w-full resize-y rounded-control bg-(--lift-150) lift-edge px-3 py-2 text-sm",
        "border-none outline-none ring-0 focus:outline-none focus:ring-0",
        "placeholder:text-(--text-subtle)",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
    />
  );
}
