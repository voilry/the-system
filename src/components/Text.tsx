/**
 * THE SYSTEM — typography component.
 *
 * Source of truth: docs/design.md 5 (typography). Sentence case always, no
 * positive tracking on labels, two weights per screen at most.
 */

import React from 'react';
import { Text as RNText, type StyleProp, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import { type as typeScale, type TypeToken, fallbackFont } from '../theme/typography';
import { fontMode } from '../theme/fonts';
import { colors as palette } from '../theme/tokens';

export interface TextProps extends RNTextProps {
  variant?: TypeToken;
  color?: string;
  align?: TextStyle['textAlign'];
  style?: StyleProp<TextStyle>;
}

export function Text({
  variant = 'body',
  color = palette['text-1'],
  align,
  style,
  ...rest
}: TextProps): React.ReactElement {
  const base = typeScale[variant];
  // design.md 5.3 — the system sans stands in when the web font is not
  // ready. The splash is held until the fonts are loaded, so this only
  // happens when a font failed to load at all, and then the system sans is
  // the honest face rather than a name Android cannot find.
  const family = fontMode() === 'web' ? base.fontFamily : fallbackFont;

  return (
    <RNText
      {...rest}
      style={[
        {
          fontFamily: family,
          fontSize: base.fontSize,
          lineHeight: base.lineHeight,
          letterSpacing: base.letterSpacing,
          color,
          textAlign: align,
        },
        style,
      ]}
    />
  );
}

/** The System's own line: display face, at most ten words. */
export function SystemLine({
  children,
  color = palette['text-1'],
  align = 'left',
}: {
  children: React.ReactNode;
  color?: string;
  align?: TextStyle['textAlign'];
}): React.ReactElement {
  return (
    <Text variant="display-l" color={color} align={align}>
      {children}
    </Text>
  );
}
