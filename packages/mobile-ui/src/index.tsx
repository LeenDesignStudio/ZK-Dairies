import { direction, type Locale } from '@zk/i18n';
import type { ReactNode } from 'react';
import { Pressable, Text, TextInput, View, type TextInputProps } from 'react-native';
import { purple, type as typeScale } from './tokens';

export { purple, type as typeScale } from './tokens';

export function Screen({ locale, children }: { locale: Locale; children: ReactNode }) {
  const rtl = direction(locale) === 'rtl';
  return (
    <View style={{ flex: 1, backgroundColor: '#F4F6FB', padding: 24, direction: rtl ? 'rtl' : 'ltr' }}>
      {children}
    </View>
  );
}

export function Title({ children }: { children: string }) {
  return (
    <Text style={{ fontSize: typeScale.title, fontWeight: '700', color: '#0F1B2D', marginBottom: 8 }}>
      {children}
    </Text>
  );
}

export function Body({ children }: { children: string }) {
  return <Text style={{ fontSize: typeScale.body, lineHeight: 28, color: '#334155', marginBottom: 16 }}>{children}</Text>;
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
      <Text style={{ fontSize: typeScale.label, color: '#0F1B2D', marginBottom: 8 }}>{label}</Text>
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
          color: '#0F1B2D',
          backgroundColor: '#FFFFFF',
          borderWidth: 1,
          borderColor: '#E6E8EF',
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
  const background = tone === 'danger' ? '#DC2626' : purple;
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
