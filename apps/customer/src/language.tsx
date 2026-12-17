import { Segmented, font, brand, muted } from '@zk/mobile-ui';
import { Pressable, Text, View } from 'react-native';
import { useLocale } from './locale';

const NAMES = [
  { value: 'en', label: 'English' },
  { value: 'ur', label: 'اردو' },
] as const;

export function LanguageLine() {
  const { locale, setLocale } = useLocale();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 12 }}>
      {NAMES.map((item) => (
        <Pressable key={item.value} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{ selected: locale === item.value }} hitSlop={12} onPress={() => setLocale(item.value)}>
          <Text style={{ fontFamily: locale === item.value ? font.bold : font.body, fontSize: 14, color: locale === item.value ? brand : muted }}>{item.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function LanguageChoice({ label, onChange }: { label?: string; onChange?: (next: 'en' | 'ur') => void }) {
  const { locale, setLocale } = useLocale();
  return (
    <Segmented
      label={label}
      options={NAMES}
      value={locale}
      onChange={(next) => {
        setLocale(next);
        onChange?.(next);
      }}
    />
  );
}
