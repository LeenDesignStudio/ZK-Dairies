import { Platform } from 'react-native';

export type PhoneDetails = { model?: string; platform: string };

/** What staff see next to a phone that asks for approval. */
export function phoneDetails(): PhoneDetails {
  if (Platform.OS === 'android') {
    const { Brand, Model, Release } = Platform.constants;
    const brand = Brand ? `${Brand[0]?.toUpperCase() ?? ''}${Brand.slice(1)}` : '';
    return { model: `${brand} ${Model ?? ''}`.trim().slice(0, 80) || undefined, platform: `Android ${Release ?? ''}`.trim() };
  }
  if (Platform.OS === 'ios') {
    return { model: Platform.isPad ? 'iPad' : 'iPhone', platform: `iOS ${Platform.Version}` };
  }
  return { platform: 'Web' };
}
