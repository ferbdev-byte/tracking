import { createElement, forwardRef, type ForwardRefExoticComponent, type RefAttributes, type SVGProps } from 'react';

/** One drawing: its paths as [d, opacity?]. A path with an opacity is the soft tinted area of the duotone drawing. */
type Glyph = ReadonlyArray<readonly [d: string, opacity?: number]>;

export interface HubIconProps extends Omit<SVGProps<SVGSVGElement>, 'ref'> {
  /** Width and height in px (default 24). */
  size?: number | string;
  /** Accepted so older call sites keep compiling; 2.25 and up asks for the bold drawing. */
  strokeWidth?: number | string;
  absoluteStrokeWidth?: boolean;
  /** Force one drawing. By default icons under 17px are bold (they stay readable) and larger ones are duotone. */
  weight?: 'duotone' | 'bold';
}

export type HubIcon = ForwardRefExoticComponent<HubIconProps & RefAttributes<SVGSVGElement>>;

/** The size a Tailwind class gives the icon when no `size` prop is passed (size-4, w-3.5, h-5...), in px. */
function classSize(className: string | undefined): number | undefined {
  const match = className?.match(/(?:^|\s)(?:size|w|h)-(\d+(?:\.\d+)?)(?=\s|$)/);
  return match ? Number(match[1]) * 4 : undefined;
}

/**
 * Builds one icon component of the hub set. Used only by ./generated.tsx (see scripts/generate-hub-icons.cjs).
 * The component draws in `currentColor`, is hidden from screen readers unless it is given a label, and forwards its ref.
 */
export function createHubIcon(name: string, glyph: string, duotone: Glyph, bold: Glyph): HubIcon {
  const Icon = forwardRef<SVGSVGElement, HubIconProps>(function HubIconComponent(
    { size, color, strokeWidth, absoluteStrokeWidth: _absoluteStrokeWidth, weight, className, children, ...rest },
    ref,
  ) {
    const px = size === undefined ? classSize(className) ?? 24 : Number(size);
    const useBold = weight ? weight === 'bold' : Number(strokeWidth) >= 2.25 || (Number.isFinite(px) && px < 17);
    const labelled = rest['aria-label'] !== undefined || rest['aria-labelledby'] !== undefined || rest.role !== undefined;
    return createElement(
      'svg',
      {
        ref,
        xmlns: 'http://www.w3.org/2000/svg',
        width: size ?? 24,
        height: size ?? 24,
        viewBox: '0 0 256 256',
        fill: color ?? 'currentColor',
        'aria-hidden': labelled ? undefined : true,
        ...rest,
        className: `hub-icon hub-icon-${glyph}${className ? ` ${className}` : ''}`,
      },
      (useBold ? bold : duotone).map(([d, opacity], index) => createElement('path', { key: index, d, opacity })),
      children,
    );
  });
  Icon.displayName = name;
  return Icon;
}
