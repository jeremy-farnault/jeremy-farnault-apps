"use client";

import { ColorPicker as BaseColorPicker, COLOR_PALETTE } from "@jf/ui";
import { OfflineLock } from "./offline-lock";

type Props = {
  value: string;
  onChange: (color: string) => void;
};

export function ColorPicker({ value, onChange }: Props) {
  return (
    <OfflineLock>
      <BaseColorPicker palette={COLOR_PALETTE} value={value} onChange={onChange} />
    </OfflineLock>
  );
}
