"use client";

export function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control text-(--text-subtle) transition-[color,background-color] hover:bg-(--surface-150) hover:text-(--text)"
    >
      {children}
    </button>
  );
}
