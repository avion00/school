/**
 * The one diagonal hatch used across the design for "no data / holiday /
 * pending" fills. Render it once inside an <svg>'s <defs> and reference it
 * with `fill={hatchFill(id)}`. Outside SVG, use the `.bg-hatch` utility
 * (index.css), which draws the same stripes from the same token.
 */
export const HATCH_SPACING = 7;
const STRIPE_WIDTH = 2;

export function HatchPattern({ id }: { id: string }) {
  return (
    <pattern id={id} patternUnits="userSpaceOnUse" width={HATCH_SPACING} height={HATCH_SPACING} patternTransform="rotate(45)">
      <rect width={HATCH_SPACING} height={HATCH_SPACING} className="fill-surface" />
      <rect width={STRIPE_WIDTH} height={HATCH_SPACING} className="fill-hatch" />
    </pattern>
  );
}

export const hatchFill = (id: string) => `url(#${id})`;
