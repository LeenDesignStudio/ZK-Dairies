// Colours and type from the ZK Premier Dairies product design (Figma, page 02 · Phase 2).
// The older `tokens.ts` scale stays for screens that still use the large-type kit.

export const color = {
  brand: '#00803A',
  dark: '#0A4026',
  tint: '#D3ECDC',
  soft: '#EAF5EE',
  ink: '#0E2218',
  label: '#34443C',
  muted: '#4A5A52',
  faint: '#96A49D',
  line: '#E2E9E5',
  border: '#CCD6D0',
  page: '#F6F8F7',
  subtle: '#F1F5F3',
  dim: '#F8FAF9',
  white: '#FFFFFF',
  success: '#15803D',
  successSoft: '#DCFCE7',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  danger: '#991B1B',
  dangerSoft: '#FEE2E2',
  dangerStrong: '#DC2626',
  dangerText: '#B91C1C',
  dangerPale: '#FEF2F2',
  amber: '#F59E0B',
  purple: '#7C3AED',
  scrim: 'rgba(14, 34, 24, 0.45)',
} as const;

export type ColorName = keyof typeof color;

// Font family names registered by each app with expo-font (see the app's root layout).
export const font = {
  heading: 'PlusJakartaSans_700Bold',
  display: 'PlusJakartaSans_800ExtraBold',
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export type FontName = keyof typeof font;
