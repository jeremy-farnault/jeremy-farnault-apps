import type { CSSProperties, ReactNode } from "react";

/**
 * The look of every chart tooltip: inverse text on a dark chip. For Recharts' own tooltip,
 * spread `chartTooltipStyles` into `<Tooltip>`; for a custom `content`, wrap it in
 * `ChartTooltipBox`.
 */
const BOX: CSSProperties = {
  fontSize: 11,
  borderRadius: 12,
  backgroundColor: "var(--text-secondary)",
  color: "var(--text-inverse)",
};

export const chartTooltipStyles: {
  contentStyle: CSSProperties;
  labelStyle: CSSProperties;
  itemStyle: CSSProperties;
} = {
  contentStyle: { ...BOX, border: "none" },
  labelStyle: { color: "var(--text-inverse)" },
  itemStyle: { color: "var(--text-inverse)" },
};

export function ChartTooltipBox({ children }: { children: ReactNode }) {
  return <div style={{ ...BOX, padding: "8px 12px" }}>{children}</div>;
}

/** The series' colour, before its line in the tooltip. */
export function ChartTooltipDot({ color }: { color: string | undefined }) {
  return (
    <span
      style={{
        width: 6,
        height: 6,
        borderRadius: "50%",
        backgroundColor: color,
        flexShrink: 0,
        display: "inline-block",
      }}
    />
  );
}
