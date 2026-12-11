import { direction, type Locale } from '@zk/i18n';
import type { ReactNode } from 'react';
import { Pressable, Text, TextInput, View, type TextInputProps } from 'react-native';
import { AlignProvider, useAlign } from './context';
import { brand, ink, line, muted, page, type as typeScale } from './tokens';

export { textAlignFor } from './align';
export { AlignProvider, useAlign } from './context';
export { color, font, type ColorName, type FontName } from './design';
export { icons, type IconName } from './icons';
export * from './kit';

export { brand, dark, ink, line, muted, page, soft, type as typeScale } from './tokens';

export function Screen({ locale, children }: { locale: Locale; children: ReactNode }) {
  const rtl = direction(locale) === 'rtl';
  return (
    <AlignProvider locale={locale}>
      <View style={{ flex: 1, backgroundColor: page, padding: 24, direction: rtl ? 'rtl' : 'ltr' }}>{children}</View>
    </AlignProvider>
  );
}

export function Title({ children }: { children: string }) {
  const align = useAlign();
  return (
    <Text style={{ fontSize: typeScale.title, fontWeight: '700', color: ink, marginBottom: 8, textAlign: align }}>
      {children}
    </Text>
  );
}

export function Body({ children }: { children: string }) {
  const align = useAlign();
  return <Text style={{ fontSize: typeScale.body, lineHeight: 28, color: muted, marginBottom: 16, textAlign: align }}>{children}</Text>;
}

export function Field({
  label,
  value,
  onChangeText,
  keyboard,
  secure,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  keyboard?: TextInputProps['keyboardType'];
  secure?: boolean;
}) {
  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={{ fontSize: typeScale.label, color: ink, marginBottom: 8 }}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboard}
        secureTextEntry={secure}
        autoCapitalize="none"
        testID={label}
        accessibilityLabel={label}
        style={{
          fontSize: 22,
          color: ink,
          backgroundColor: '#FFFFFF',
          borderWidth: 1,
          borderColor: line,
          borderRadius: 16,
          paddingHorizontal: 16,
          paddingVertical: 14,
        }}
      />
    </View>
  );
}

export function Button({
  label,
  onPress,
  disabled,
  tone,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'danger';
}) {
  const background = tone === 'danger' ? '#DC2626' : brand;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={{
        backgroundColor: background,
        opacity: disabled ? 0.5 : 1,
        borderRadius: 16,
        minHeight: 56,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 20,
        marginBottom: 12,
      }}
    >
      <Text style={{ color: '#FFFFFF', fontSize: typeScale.button, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}
