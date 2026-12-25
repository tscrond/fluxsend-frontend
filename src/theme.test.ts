import { describe, expect, it } from 'vitest';
import {
  createAppTheme,
  motionCurves,
  motionDurations,
  motionTokens,
  type ThemeMode,
} from '@/theme';

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const linear = channels.map((channel) => (
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  ));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(foreground: string, background: string): number {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

describe.each<ThemeMode>(['light', 'dark'])('application theme %s', (mode) => {
  const theme = createAppTheme(mode);

  it('keeps normal text and primary actions readable', () => {
    expect(contrast(theme.palette.text.primary, theme.palette.background.default)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(theme.palette.primary.main, theme.palette.primary.contrastText)).toBeGreaterThanOrEqual(4.5);
  });

  it('uses readable body weight and shared radii', () => {
    expect(theme.typography.body1.fontWeight).toBe(500);
    expect(theme.typography.h1.fontWeight).toBe(700);
    expect(theme.shape.borderRadius).toBe(8);
  });
});

it('keeps product motion brief and consistent', () => {
  expect(Object.values(motionTokens.duration).every((value) => Number.parseInt(value, 10) <= 400)).toBe(true);
  expect(motionTokens.duration.normal).toBe(`${motionDurations.normal * 1000}ms`);
  expect(createAppTheme('light').transitions.duration.enteringScreen).toBe(220);
  expect(createAppTheme('light').transitions.duration.leavingScreen).toBe(140);
  expect(motionTokens.easing.standard).toBe('cubic-bezier(0.32, 0.72, 0, 1)');
  expect(motionCurves.standard).toEqual([0.32, 0.72, 0, 1]);
});
