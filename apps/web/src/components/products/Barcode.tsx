'use client';

import { useMemo } from 'react';
import { barcodeBars } from '@/lib/barcode';

/** Code-barres Code 128B dessiné en SVG (net à l'écran comme à l'impression). */
export function Barcode({ value, height = 36, className }: { value: string; height?: number; className?: string }) {
  const { bars, modules } = useMemo(() => barcodeBars(value), [value]);
  return (
    <svg
      viewBox={`0 0 ${modules} ${height}`}
      preserveAspectRatio="none"
      className={className}
      role="img"
      aria-label={value}
    >
      {bars.map((bar) => (
        <rect key={bar.x} x={bar.x} y={0} width={bar.width} height={height} fill="currentColor" />
      ))}
    </svg>
  );
}
