/**
 * THE SYSTEM — glyphs.
 *
 * Source of truth: docs/design.md 14 (iconography): solid, filled glyphs
 * only, no thin line icons, 24dp grid, rounded terminals. No emoji anywhere.
 *
 * The identity glyphs are drawn as SVG paths. Everyday glyphs are solid
 * shapes, not outlines.
 */

import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { colors, opacity, sizes } from '../theme/tokens';

export type GlyphName =
  | 'space'
  | 'today'
  | 'vault'
  | 'you'
  | 'xp'
  | 'gold'
  | 'key'
  | 'close'
  | 'back'
  | 'check'
  | 'lock'
  | 'settings'
  | 'shard'
  | 'flame'
  | 'grip';

export interface GlyphProps {
  name: GlyphName;
  size?: number;
  color?: string;
}

export function Glyph({
  name,
  size = sizes.glyphGrid,
  color = colors['text-1'],
}: GlyphProps): React.ReactElement {
  switch (name) {
    case 'space':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path
            d="M12 3.2c2.4 0 3.5 1.7 5.2 2.6 1.8 1 3.4 1.1 4 2.9.7 2-.5 3.3-1.1 4.9-.7 1.9-.7 3.9-2.6 5.2-1.9 1.3-3.9.7-5.6 1.3-1.8.6-3.3 1.9-5.3 1.2-1.9-.7-2.4-2.6-3.2-4.4C2.6 14 1 12.8 1.6 10.4c.6-2.4 2.5-2.7 4-3.9C7.3 5.3 8.4 3.2 12 3.2Z"
            fill={color}
          />
        </Svg>
      );
    case 'today':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path
            d="M6 21V10.5C6 6.4 8.7 3 12 3s6 3.4 6 7.5V21h-4.2v-7.4c0-1.2-.8-2.1-1.8-2.1s-1.8.9-1.8 2.1V21H6Z"
            fill={color}
          />
        </Svg>
      );
    case 'vault':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path
            d="M12 2.5c4.6 0 8.5 3.3 8.5 7.9 0 4.7-3.9 9.2-8.5 11.1-4.6-1.9-8.5-6.4-8.5-11.1C3.5 5.8 7.4 2.5 12 2.5Z"
            fill={color}
          />
        </Svg>
      );
    case 'you':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Circle cx={12} cy={7.4} r={4.2} fill={color} />
          <Path d="M3.6 21c0-4.4 3.8-7.4 8.4-7.4s8.4 3 8.4 7.4H3.6Z" fill={color} />
        </Svg>
      );
    case 'xp':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path
            d="M12 1.8c.7 4.9 2.5 7.1 7.2 7.8-4.7.7-6.5 2.9-7.2 7.8-.7-4.9-2.5-7.1-7.2-7.8C9.5 8.9 11.3 6.7 12 1.8Z"
            fill={color}
          />
          <Path d="M18.4 14.2c.4 2.6 1.4 3.8 3.9 4.2-2.5.4-3.5 1.6-3.9 4.2-.4-2.6-1.4-3.8-3.9-4.2 2.5-.4 3.5-1.6 3.9-4.2Z" fill={color} />
        </Svg>
      );
    case 'gold':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Circle cx={12} cy={12} r={9.2} fill={color} />
          <Circle cx={12} cy={12} r={4.4} fill={colors.ink} opacity={opacity.glyphInk} />
        </Svg>
      );
    case 'key':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Circle cx={7.6} cy={16.4} r={4.6} fill={color} />
          <Path d="M10.8 13.2 20 4h-3.6l-1.8 1.8-1.5-1.5-1.8 1.8-1.5-1.5-2.4 2.4 4.2 4.2Z" fill={color} />
        </Svg>
      );
    case 'shard':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path d="M12 2 21 9l-4 13H7L3 9l9-7Z" fill={color} />
        </Svg>
      );
    case 'flame':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path d="M12 1.5c1 4.2 5.8 5.7 5.8 10.6 0 3.2-2.6 6.4-5.8 6.4s-5.8-3.2-5.8-6.4C6.2 9.3 9.6 7 12 1.5Z" fill={color} />
        </Svg>
      );
    case 'close':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path
            d="M6.4 4.8 12 10.4l5.6-5.6 1.6 1.6L13.6 12l5.6 5.6-1.6 1.6L12 13.6l-5.6 5.6-1.6-1.6L10.4 12 4.8 6.4l1.6-1.6Z"
            fill={color}
          />
        </Svg>
      );
    case 'back':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path d="M14.8 3.6 6.4 12l8.4 8.4 2.4-2.4L10.8 12l6.4-6-2.4-2.4Z" fill={color} />
        </Svg>
      );
    case 'check':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path d="M20.3 5.6 9.1 17.2 3.7 11.8l2.2-2.2 3.2 3.2 9-9.4 2.2 2.2Z" fill={color} />
        </Svg>
      );
    case 'lock':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Rect x={4.5} y={10.5} width={15} height={11} rx={3.2} fill={color} />
          <Path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7h-2.6V7.8a1.4 1.4 0 0 0-2.8 0v2.7H8Z" fill={color} />
        </Svg>
      );
    case 'settings':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path
            d="M4 7.2h7.2V4.6H4v2.6Zm8.8 0H20V4.6h-7.2v2.6ZM4 16.8h2.6v-2.6H4v2.6Zm4.2 0h11.8v-2.6H8.2v2.6Zm5.2-6.1H20V8.1h-2.6v2.6Zm-5.2 0h5.8V8.1H8.2v2.6ZM4 12h2.6V9.4H4V12Zm4.2 0h2.6V9.4H8.2V12Z"
            fill={color}
            stroke={color}
            strokeWidth={0.5}
          />
        </Svg>
      );
    case 'grip':
      // Two rows of three dots. The drag handle.
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Rect x="6" y="7" width="3" height="3" rx="1.5" fill={color} />
          <Rect x="10.5" y="7" width="3" height="3" rx="1.5" fill={color} />
          <Rect x="15" y="7" width="3" height="3" rx="1.5" fill={color} />
          <Rect x="6" y="14" width="3" height="3" rx="1.5" fill={color} />
          <Rect x="10.5" y="14" width="3" height="3" rx="1.5" fill={color} />
          <Rect x="15" y="14" width="3" height="3" rx="1.5" fill={color} />
        </Svg>
      );
    default:
      return <Rect width={size} height={size} fill={color} />;
  }
}
