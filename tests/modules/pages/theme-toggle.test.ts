import { describe, expect, it } from 'vitest';
import { getNextTheme, resolveThemePreference } from '@/components/layout/ThemeToggle';
import { formatPartnerTypeLabel } from '@/modules/pages/view-helpers';

describe('ThemeToggle helpers', () => {
  it('prefers explicit stored theme over system color-scheme', () => {
    expect(resolveThemePreference('light', true)).toBe('light');
    expect(resolveThemePreference('dark', false)).toBe('dark');
  });

  it('falls back to system dark-mode preference when stored value is missing or invalid', () => {
    expect(resolveThemePreference(null, true)).toBe('dark');
    expect(resolveThemePreference(undefined, false)).toBe('light');
    expect(resolveThemePreference('invalid-value', true)).toBe('dark');
  });

  it('flips between light and dark modes deterministically', () => {
    expect(getNextTheme('light')).toBe('dark');
    expect(getNextTheme('dark')).toBe('light');
  });
});

describe('formatPartnerTypeLabel', () => {
  it('maps English partnerType defaults into Vietnamese and preserves custom Vietnamese labels', () => {
    expect(formatPartnerTypeLabel('enterprise')).toBe('Doanh nghiệp');
    expect(formatPartnerTypeLabel('Academic')).toBe('Học thuật');
    expect(formatPartnerTypeLabel('Đối tác chiến lược')).toBe('Đối tác chiến lược');
  });
});
