import { direction, type Locale } from '@zk/i18n';
import { Check, ChevronLeft, Delete, ImageIcon, Minus, Plus, type LucideIcon } from 'lucide-react-native';
import { createContext, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Image, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { textAlignFor } from './align';
import {
  brand,
  danger,
  dangerSoft,
  dark,
  edge,
  faint,
  fill,
  font,
  ink,
  line,
  muted,
  page,
  soft,
  success,
  successSoft,
  tint,
  warning,
  warningSoft,
  white,
} from './tokens';

export type Icon = LucideIcon;
export type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger';

const MAX_WIDTH = 480;
const LocaleContext = createContext<Locale>('en');

const TONES: Record<Tone, { back: string; text: string }> = {
  neutral: { back: fill, text: muted },
  brand: { back: tint, text: dark },
  success: { back: successSoft, text: '#14532D' },
  warning: { back: warningSoft, text: '#7C3A06' },
  danger: { back: dangerSoft, text: danger },
};

const VARIANTS = {
  display: { fontFamily: font.display, fontSize: 30, lineHeight: 38, color: ink },
  h1: { fontFamily: font.heading, fontSize: 24, lineHeight: 31, color: ink },
  h2: { fontFamily: font.heading, fontSize: 20, lineHeight: 26, color: ink },
  h3: { fontFamily: font.bold, fontSize: 18, lineHeight: 24, color: ink },
  strong: { fontFamily: font.bold, fontSize: 15, lineHeight: 20, color: ink },
  body: { fontFamily: font.body, fontSize: 14, lineHeight: 20, color: ink },
  lead: { fontFamily: font.body, fontSize: 15, lineHeight: 21, color: muted },
  small: { fontFamily: font.body, fontSize: 13, lineHeight: 18, color: muted },
  caption: { fontFamily: font.body, fontSize: 12, lineHeight: 16, color: muted },
  label: { fontFamily: font.semi, fontSize: 12, lineHeight: 16, color: ink },
  eyebrow: { fontFamily: font.bold, fontSize: 12, lineHeight: 16, color: muted, textTransform: 'uppercase' },
} as const satisfies Record<string, TextStyle>;

function useKitLocale(): Locale {
  return useContext(LocaleContext);
}

export function Txt({
  v = 'body',
  color,
  center,
  style,
  lines,
  children,
}: {
  v?: keyof typeof VARIANTS;
  color?: string;
  center?: boolean;
  style?: StyleProp<TextStyle>;
  lines?: number;
  children: ReactNode;
}) {
  const locale = useKitLocale();
  // The Latin files have no Urdu letters, and Urdu needs taller lines.
  const urdu: TextStyle | null = locale === 'ur' ? { lineHeight: Math.round(VARIANTS[v].lineHeight * 1.25) } : null;
  return (
    <Text numberOfLines={lines} style={[VARIANTS[v], urdu, { textAlign: center ? 'center' : textAlignFor(locale) }, color ? { color } : null, style]}>
      {children}
    </Text>
  );
}

export type TabItem = { key: string; label: string; icon: Icon; onPress: () => void };

/**
 * Keyboard height on Android. The app draws edge to edge, so adjustResize no longer lifts the
 * pinned footer, and a screen opened while the keyboard is already up gets no show event.
 */
function useAndroidKeyboard(): number {
  const [height, setHeight] = useState(() => (Platform.OS === 'android' ? (Keyboard.metrics()?.height ?? 0) : 0));
  useEffect(() => {
    if (Platform.OS !== 'android') {
      return undefined;
    }
    setHeight(Keyboard.metrics()?.height ?? 0);
    const shown = Keyboard.addListener('keyboardDidShow', (event) => setHeight(event.endCoordinates.height));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setHeight(0));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return height;
}

/** The frame every screen uses: a header, a scrolling middle, then a pinned footer and tab bar. */
export function Scaffold({
  locale,
  header,
  footer,
  tabs,
  active,
  surface = page,
  flushHeader,
  children,
}: {
  locale: Locale;
  header?: ReactNode;
  footer?: ReactNode;
  tabs?: readonly TabItem[];
  active?: string;
  surface?: string;
  flushHeader?: boolean;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const flow = direction(locale);
  const keyboard = useAndroidKeyboard();
  return (
    <LocaleContext.Provider value={locale}>
      <View style={{ flex: 1, backgroundColor: surface, direction: flow, alignItems: 'center' }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, width: '100%', paddingBottom: keyboard }}>
          {header ? (
            <View style={{ width: '100%', maxWidth: flushHeader ? undefined : MAX_WIDTH, alignSelf: 'center', paddingTop: flushHeader ? 0 : insets.top + 16, paddingHorizontal: flushHeader ? 0 : 20 }}>{header}</View>
          ) : null}
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, alignItems: 'center' }} keyboardShouldPersistTaps="handled">
            <View style={{ width: '100%', maxWidth: MAX_WIDTH, flexGrow: 1, gap: 14, paddingHorizontal: 20, paddingTop: header ? 16 : insets.top + 16, paddingBottom: 24 }}>{children}</View>
          </ScrollView>
          {footer ? (
            <View style={{ width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 12, paddingBottom: tabs ? 12 : insets.bottom + 20 }}>{footer}</View>
          ) : null}
        </KeyboardAvoidingView>
        {tabs ? <TabBar items={tabs} active={active} bottom={insets.bottom} /> : null}
      </View>
    </LocaleContext.Provider>
  );
}

function TabBar({ items, active, bottom }: { items: readonly TabItem[]; active?: string; bottom: number }) {
  return (
    <View accessibilityRole="tablist" style={{ width: '100%', alignItems: 'center', borderTopWidth: 1, borderColor: line, backgroundColor: white, paddingBottom: bottom }}>
      <View style={{ flexDirection: 'row', width: '100%', maxWidth: MAX_WIDTH, height: 72 }}>
        {items.map((item) => {
          const on = item.key === active;
          const Glyph = item.icon;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: on }}
              testID={`tab-${item.key}`}
              onPress={item.onPress}
              style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 }}
            >
              <Glyph size={20} color={on ? brand : muted} strokeWidth={2} />
              <Text numberOfLines={1} style={{ fontFamily: on ? font.bold : font.body, fontSize: 11, color: on ? brand : muted }}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function IconButton({ icon: Glyph, label, onPress, bare, color = ink }: { icon: Icon; label: string; onPress: () => void; bare?: boolean; color?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', ...(bare ? null : { borderWidth: 1, borderColor: line, backgroundColor: white }) }}
    >
      <Glyph size={20} color={color} strokeWidth={2} />
    </Pressable>
  );
}

export function Header({ title, eyebrow, back, backLabel, right }: { title: string; eyebrow?: string; back?: () => void; backLabel?: string; right?: ReactNode }) {
  const rtl = direction(useKitLocale()) === 'rtl';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
      {back ? (
        <View style={{ transform: [{ scaleX: rtl ? -1 : 1 }] }}>
          <IconButton icon={ChevronLeft} label={backLabel ?? title} onPress={back} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        {eyebrow ? <Txt v="caption">{eyebrow}</Txt> : null}
        <Text accessibilityRole="header" numberOfLines={1} style={[back ? VARIANTS.h2 : VARIANTS.h1, { textAlign: rtl ? 'right' : 'left' }]}>
          {title}
        </Text>
      </View>
      {right}
    </View>
  );
}

export function Card({ children, onPress, style, label }: { children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; label?: string }) {
  const base: ViewStyle = { backgroundColor: white, borderWidth: 1, borderColor: line, borderRadius: 16, padding: 16, gap: 8 };
  if (onPress) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[base, style]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[base, style]}>{children}</View>;
}

export function Row({ children, gap = 12, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

export function Grow({ children, gap = 2 }: { children?: ReactNode; gap?: number }) {
  return <View style={{ flex: 1, gap }}>{children}</View>;
}

export function KeyValue({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <Row>
      <Txt color={muted}>{label}</Txt>
      <View style={{ flex: 1, minWidth: 0, alignItems: 'flex-end' }}>
        <Txt v="body" color={tone} style={{ fontFamily: font.bold, maxWidth: '100%' }}>
          {value}
        </Txt>
      </View>
    </Row>
  );
}

const BUTTONS = {
  success: { back: success, text: white, border: success },
  dark: { back: ink, text: white, border: ink },
  primary: { back: brand, text: white, border: brand },
  secondary: { back: white, text: ink, border: edge },
  soft: { back: soft, text: brand, border: soft },
  danger: { back: danger, text: white, border: danger },
  dangerOutline: { back: white, text: danger, border: '#F6C7C7' },
  link: { back: 'transparent', text: brand, border: 'transparent' },
  dangerLink: { back: 'transparent', text: danger, border: 'transparent' },
} as const;

export function Btn({
  label,
  onPress,
  kind = 'primary',
  icon: Glyph,
  disabled,
  grow,
  small,
  testID,
}: {
  label: string;
  onPress: () => void;
  kind?: keyof typeof BUTTONS;
  icon?: Icon;
  disabled?: boolean;
  grow?: boolean;
  small?: boolean;
  testID?: string;
}) {
  const look = BUTTONS[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled === true }}
      testID={testID}
      disabled={disabled}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        minHeight: small ? 44 : 48,
        paddingHorizontal: small ? 14 : 20,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: look.border,
        backgroundColor: look.back,
        opacity: disabled ? 0.5 : 1,
        ...(grow ? { flex: 1 } : null),
      }}
    >
      {Glyph ? <Glyph size={18} color={look.text} strokeWidth={2} /> : null}
      <Text style={{ fontFamily: font.bold, fontSize: small ? 14 : 15, color: look.text, textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
}

export function Link({ label, onPress, color = brand }: { label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={onPress} hitSlop={12}>
      <Text style={{ fontFamily: font.semi, fontSize: 14, color }}>{label}</Text>
    </Pressable>
  );
}

/** The border shows focus, so the browser's own ring is not needed. */
const noOutline = { outlineStyle: 'none' } as object;

export function Input({
  label,
  value,
  onChangeText,
  placeholder,
  keyboard,
  secure,
  hint,
  error,
  multiline,
  prefix,
  right,
  disabled,
  maxLength,
}: {
  label?: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  keyboard?: TextInputProps['keyboardType'];
  secure?: boolean;
  hint?: string;
  error?: string;
  multiline?: boolean;
  prefix?: string;
  right?: ReactNode;
  disabled?: boolean;
  maxLength?: number;
}) {
  const locale = useKitLocale();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      {label ? <Txt v="label">{label}</Txt> : null}
      <Row gap={8}>
        {prefix ? (
          <View style={{ height: 48, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: edge, backgroundColor: white, justifyContent: 'center' }}>
            <Txt v="strong">{prefix}</Txt>
          </View>
        ) : null}
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: error ? danger : focused ? brand : edge, backgroundColor: disabled ? fill : white, paddingHorizontal: 12 }}>
          <TextInput
            value={value}
            onChangeText={onChangeText}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder={placeholder}
            placeholderTextColor={faint}
            keyboardType={keyboard}
            secureTextEntry={secure}
            editable={!disabled}
            multiline={multiline}
            maxLength={maxLength}
            autoCapitalize={keyboard ? 'none' : 'sentences'}
            testID={label ?? placeholder}
            accessibilityLabel={label ?? placeholder}
            style={{ flex: 1, minWidth: 0, minHeight: multiline ? 72 : 44, ...noOutline, paddingVertical: 10, fontFamily: font.body, fontSize: 15, color: ink, textAlign: textAlignFor(locale), textAlignVertical: multiline ? 'top' : 'center' }}
          />
          {right}
        </View>
      </Row>
      {error ? <Txt v="caption" color={danger}>{error}</Txt> : hint ? <Txt v="caption">{hint}</Txt> : null}
    </View>
  );
}

/** A field that opens something else, such as a date list. */
export function Picker({ label, value, onPress, icon: Glyph }: { label?: string; value: string; onPress: () => void; icon?: Icon }) {
  return (
    <View style={{ gap: 6 }}>
      {label ? <Txt v="label">{label}</Txt> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label ?? ''} ${value}`.trim()}
        onPress={onPress}
        style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: 12, gap: 8, borderRadius: 10, borderWidth: 1, borderColor: edge, backgroundColor: white }}
      >
        <View style={{ flex: 1 }}>
          <Txt v="body" style={{ fontSize: 15 }}>{value}</Txt>
        </View>
        {Glyph ? <Glyph size={18} color={ink} strokeWidth={2} /> : null}
      </Pressable>
    </View>
  );
}

export function Stepper({ value, text, min = 1, max = 20, onChange, less, more }: { value: number; text?: string; min?: number; max?: number; onChange: (value: number) => void; less: string; more: string }) {
  const side = (Glyph: Icon, label: string, next: number, off: boolean) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={off} onPress={() => onChange(next)} style={{ width: 40, height: 40, borderRadius: 8, backgroundColor: fill, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.4 : 1 }}>
      <Glyph size={16} color={ink} strokeWidth={2.5} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 48, paddingHorizontal: 4, borderRadius: 10, borderWidth: 1, borderColor: edge, backgroundColor: white }}>
      {side(Minus, less, value - 1, value <= min)}
      <Txt v="strong">{text ?? String(value)}</Txt>
      {side(Plus, more, value + 1, value >= max)}
    </View>
  );
}

export function Segmented<T extends string>({ options, value, onChange, label }: { options: readonly { value: T; label: string }[]; value: T; onChange: (value: T) => void; label?: string }) {
  return (
    <View style={{ gap: 6 }}>
      {label ? <Txt v="label">{label}</Txt> : null}
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', padding: 3, borderRadius: 10, backgroundColor: fill }}>
        {options.map((option) => {
          const on = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ checked: on }}
              onPress={() => onChange(option.value)}
              style={{ flex: 1, minHeight: 40, paddingHorizontal: 4, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? white : 'transparent' }}
            >
              <Text numberOfLines={1} style={{ fontFamily: on ? font.bold : font.body, fontSize: 13, color: on ? ink : muted }}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Small choices that wrap, such as amounts, days, or rating words. */
export function Chips<T extends string>({ options, selected, onToggle, even }: { options: readonly { value: T; label: string }[]; selected: readonly T[]; onToggle: (value: T) => void; even?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((option) => {
        const on = selected.includes(option.value);
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityLabel={option.label}
            accessibilityState={{ selected: on }}
            onPress={() => onToggle(option.value)}
            style={{ minHeight: 40, paddingHorizontal: even ? 4 : 14, borderRadius: 10, borderWidth: 1, borderColor: on ? brand : edge, backgroundColor: on ? soft : white, alignItems: 'center', justifyContent: 'center', ...(even ? { flexGrow: 1, flexBasis: 0 } : null) }}
          >
            <Text style={{ fontFamily: on ? font.bold : font.semi, fontSize: 13, color: on ? brand : ink }}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Toggle({ value, onChange, label, disabled }: { value: boolean; onChange: (value: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: disabled === true }}
      disabled={disabled}
      hitSlop={10}
      onPress={() => onChange(!value)}
      style={{ width: 44, height: 24, borderRadius: 12, padding: 2, backgroundColor: value ? brand : edge, alignItems: value ? 'flex-end' : 'flex-start', opacity: disabled ? 0.5 : 1 }}
    >
      <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: white }} />
    </Pressable>
  );
}

export function CheckRow({ value, onChange, label }: { value: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: value }} onPress={() => onChange(!value)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
      <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: value ? 0 : 1.5, borderColor: edge, backgroundColor: value ? brand : white, alignItems: 'center', justifyContent: 'center' }}>
        {value ? <Check size={14} color={white} strokeWidth={3} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Txt>{label}</Txt>
      </View>
    </Pressable>
  );
}

export function RadioCard({ selected, onPress, title, detail, disabled }: { selected: boolean; onPress: () => void; title: string; detail?: string; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={title}
      accessibilityState={{ checked: selected, disabled: disabled === true }}
      disabled={disabled}
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 12, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: selected ? brand : edge, backgroundColor: selected ? soft : white, opacity: disabled ? 0.5 : 1 }}
    >
      <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: selected ? brand : '#9AA8A0', alignItems: 'center', justifyContent: 'center' }}>
        {selected ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: brand }} /> : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt style={selected ? { fontFamily: font.bold } : undefined}>{title}</Txt>
        {detail ? <Txt v="caption">{detail}</Txt> : null}
      </View>
    </Pressable>
  );
}

export function Badge({ label, tone = 'brand' }: { label: string; tone?: Tone }) {
  return (
    <View style={{ borderRadius: 99, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: TONES[tone].back }}>
      <Text style={{ fontFamily: font.semi, fontSize: 12, color: TONES[tone].text }}>{label}</Text>
    </View>
  );
}

export function Banner({ text, title, tone = 'brand', icon: Glyph }: { text: string; title?: string; tone?: Tone; icon?: Icon }) {
  const look = tone === 'brand' ? { back: soft, text: dark } : TONES[tone];
  return (
    <View accessibilityRole={tone === 'danger' ? 'alert' : undefined} style={{ flexDirection: 'row', gap: 10, alignItems: title ? 'flex-start' : 'center', padding: 12, borderRadius: 10, backgroundColor: look.back }}>
      {Glyph ? <Glyph size={16} color={look.text} strokeWidth={2} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        {title ? <Txt v="strong" color={look.text}>{title}</Txt> : null}
        <Txt v="small" color={look.text}>{text}</Txt>
      </View>
    </View>
  );
}

/** A round or square icon on a tint, used in lists and result screens. */
export function IconTile({ icon: Glyph, tone = 'neutral', size = 40, round, solid }: { icon: Icon; tone?: Tone; size?: number; round?: boolean; solid?: boolean }) {
  const strong = tone === 'danger' ? danger : tone === 'warning' ? warning : tone === 'neutral' ? muted : tone === 'success' ? success : brand;
  return (
    <View style={{ width: size, height: size, borderRadius: round ? size / 2 : 10, backgroundColor: solid ? strong : TONES[tone].back, alignItems: 'center', justifyContent: 'center' }}>
      <Glyph size={Math.round(size * 0.45)} color={solid ? white : strong} strokeWidth={2} />
    </View>
  );
}

export function Avatar({ name, size = 44, uri }: { name: string; size?: number; uri?: string | null }) {
  if (uri && /^https?:/.test(uri)) {
    return <Image source={{ uri }} accessibilityLabel={name} style={{ width: size, height: size, borderRadius: size / 2 }} />;
  }
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: brand, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: font.bold, fontSize: Math.round(size * 0.34), color: white }}>{initials(name)}</Text>
    </View>
  );
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter((word) => word.length > 0);
  const letters = words.length > 1 ? `${words[0]?.[0] ?? ''}${words[1]?.[0] ?? ''}` : (words[0] ?? '').slice(0, 2);
  return letters.toUpperCase();
}

/** A product or proof picture. It shows a neutral tile until a real picture is available. */
export function Photo({ uri, label, height = 90 }: { uri?: string | null; label: string; height?: number }) {
  if (uri && /^(https?|data|file|blob):/.test(uri)) {
    return <Image source={{ uri }} accessibilityLabel={label} resizeMode="cover" style={{ width: '100%', height, borderRadius: 10 }} />;
  }
  return (
    <View accessibilityLabel={label} style={{ width: '100%', height, borderRadius: 10, backgroundColor: fill, alignItems: 'center', justifyContent: 'center' }}>
      <ImageIcon size={22} color={faint} strokeWidth={1.5} />
    </View>
  );
}

/** One box per digit over a single hidden field, so paste and SMS autofill still work. */
export function CodeBoxes({ length, value, onChange, label }: { length: number; value: string; onChange: (value: string) => void; label: string }) {
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  return (
    <Pressable onPress={() => field.current?.focus()} style={{ direction: 'ltr' }}>
      <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
        {Array.from({ length }, (_, index) => (
          <View key={index} style={{ width: 48, height: 56, borderRadius: 12, borderWidth: index === value.length ? 2 : 1, borderColor: index === value.length ? brand : edge, backgroundColor: white, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: font.bold, fontSize: 22, color: ink }}>{value[index] ?? ''}</Text>
          </View>
        ))}
      </View>
      <TextInput
        ref={field}
        value={value}
        onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, length))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        autoFocus
        caretHidden
        testID={label}
        accessibilityLabel={label}
        style={{ position: 'absolute', width: '100%', height: '100%', opacity: Platform.OS === 'web' ? 0 : 0.011, color: 'transparent', borderWidth: 0, outlineWidth: 0 }}
      />
    </Pressable>
  );
}

export function PinPad({ value, length = 4, onChange, eraseLabel }: { value: string; length?: number; onChange: (value: string) => void; eraseLabel: string }) {
  const key = (digit: string) => (
    <Pressable key={digit} accessibilityRole="button" accessibilityLabel={digit} onPress={() => value.length < length && onChange(`${value}${digit}`)} style={{ flex: 1, height: 56, borderRadius: 12, borderWidth: 1, borderColor: line, backgroundColor: white, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: font.bold, fontSize: 22, color: ink }}>{digit}</Text>
    </Pressable>
  );
  return (
    <View style={{ gap: 10, direction: 'ltr' }}>
      <View accessibilityLabel={`${value.length} / ${length}`} style={{ flexDirection: 'row', gap: 18, justifyContent: 'center', paddingVertical: 20 }}>
        {Array.from({ length }, (_, index) => (
          <View key={index} style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: index < value.length ? brand : edge }} />
        ))}
      </View>
      {[['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9']].map((digits) => (
        <View key={digits[0]} style={{ flexDirection: 'row', gap: 10 }}>{digits.map(key)}</View>
      ))}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }} />
        {key('0')}
        <Pressable accessibilityRole="button" accessibilityLabel={eraseLabel} onPress={() => onChange(value.slice(0, -1))} style={{ flex: 1, height: 56, alignItems: 'center', justifyContent: 'center' }}>
          <Delete size={22} color={ink} strokeWidth={2} />
        </Pressable>
      </View>
    </View>
  );
}

export function Sheet({ open, onClose, title, locale, closeLabel, children }: { open: boolean; onClose: () => void; title: string; locale: Locale; closeLabel: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <LocaleContext.Provider value={locale}>
        <View style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: 'rgba(14,34,24,0.45)', direction: direction(locale) }}>
          <Pressable accessibilityRole="button" accessibilityLabel={closeLabel} onPress={onClose} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} />
          <View style={{ width: '100%', maxWidth: MAX_WIDTH, maxHeight: '90%', borderTopLeftRadius: 22, borderTopRightRadius: 22, backgroundColor: white }}>
            <ScrollView contentContainerStyle={{ gap: 12, padding: 20, paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
              <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: edge, alignSelf: 'center' }} />
              <Txt v="h2">{title}</Txt>
              {children}
            </ScrollView>
          </View>
        </View>
      </LocaleContext.Provider>
    </Modal>
  );
}

export function Empty({ icon, title, detail }: { icon: Icon; title: string; detail?: string }) {
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingVertical: 32 }}>
      <IconTile icon={icon} size={56} round />
      <Txt v="strong" center>{title}</Txt>
      {detail ? <Txt v="small" center>{detail}</Txt> : null}
    </View>
  );
}

export function Rule() {
  return <View style={{ height: 1, backgroundColor: line }} />;
}

