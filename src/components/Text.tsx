/**
 * THE SYSTEM — typography component.
 *
 * Source of truth: docs/design.md 5 (typography). Sentence case always, no
 * positive tracking on labels, two weights per screen at most.
 */

import React from 'react';
import { Text as RNText, type StyleProp, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import { type as typeScale, type TypeToken } from '../theme/typography';
import { colors as palette } from '../theme/tokens';

export interface TextProps extends RNTextProps {
  variant?: TypeToken;
  color?: string;
  /** Display face with the bold cut. */
  bold?: boolean;
  align?: TextStyle['textAlign'];
  style?: StyleProp<TextStyle>;
}

export function Text({
  variant = 'body',
  color = palette['text-1'],
  bold = false,
  align,
  style,
  ...rest
}: TextProps): React.ReactElement {
  const base = typeScale[variant];
  const fontFamily = bold && variant.startsWith('display') ? 'BricolageGrotesque_700Bold' : base.fontFamily;

  return (
    <RNText
      {...rest}
      style={[
        {
          fontFamily,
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
