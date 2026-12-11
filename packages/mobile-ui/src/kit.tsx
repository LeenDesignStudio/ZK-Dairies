// Components from the ZK Premier Dairies product design (Figma, page 02 · Phase 2).
import { direction, type Locale } from '@zk/i18n';
import type { ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { AlignProvider, useAlign } from './context';
import { color, font, type ColorName, type FontName } from './design';
import { icons, type IconName } from './icons';

export function Icon({
  name,
  size,
  tint = 'ink',
}: {
  name: IconName;
  size?: number;
  tint?: ColorName;
}) {
  const data = icons[name];
  const px = size ?? data.size;
  // Keep the design's 2 px stroke at any rendered size.
  const stroke = (2 * data.size) / px;
  return (
    <Svg width={px} height={px} viewBox={`0 0 ${data.size} ${data.size}`} fill="none">
      {data.paths.map((path, index) => (
        <Path
          key={index}
          d={path.d}
          stroke={color[tint]}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </Svg>
  );
}

export function T({
  children,
  f = 'regular',
  size = 14,
  tint = 'ink',
  lh,
  center,
  upper,
  lines,
  style,
}: {
  children: ReactNode;
  f?: FontName;
  size?: number;
  tint?: ColorName;
  lh?: number;
  center?: boolean;
  upper?: boolean;
  lines?: number;
  style?: StyleProp<TextStyle>;
}) {
  const align = useAlign();
  return (
    <Text
      numberOfLines={lines}
      style={[
        {
          fontFamily: font[f],
          fontSize: size,
          color: color[tint],
          textAlign: center ? 'center' : align,
          lineHeight: lh ? Math.round(size * lh) : undefined,
          textTransform: upper ? 'uppercase' : 'none',
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function Label({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <T f="bold" size={12} tint="muted" upper style={style}>
      {children}
    </T>
  );
}

export function Row({
  children,
  gap = 8,
  align = 'center',
  style,
}: {
  children: ReactNode;
  gap?: number;
  align?: ViewStyle['alignItems'];
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[{ flexDirection: 'row', alignItems: align, gap }, style]}>{children}</View>;
}

export function Spacer() {
  return <View style={{ flex: 1 }} />;
}

export function Card({
  children,
  pad = 16,
  gap = 10,
  radius = 16,
  tone = 'white',
  selected,
  onPress,
  style,
}: {
  children: ReactNode;
  pad?: number;
  gap?: number;
  radius?: number;
  tone?: 'white' | 'dim' | 'soft' | 'warning' | 'danger';
  selected?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const fill = {
    white: color.white,
    dim: color.dim,
    soft: color.soft,
    warning: color.warningSoft,
    danger: color.dangerSoft,
  }[tone];
  const edge =
    tone === 'warning'
      ? '#FCD34D'
      : tone === 'danger'
        ? '#FCA5A5'
        : tone === 'soft'
          ? color.tint
          : color.line;
  const body: StyleProp<ViewStyle> = [
    {
      backgroundColor: fill,
      borderWidth: selected ? 2 : 1,
      borderColor: selected ? color.brand : edge,
      borderRadius: radius,
      padding: selected ? pad - 1 : pad,
      gap,
      width: '100%',
    },
    style,
  ];
  if (onPress) {
    return (
      <Pressable accessibilityRole="button" onPress={onPress} style={body}>
        {children}
      </Pressable>
    );
  }
  return <View style={body}>{children}</View>;
}

export type BadgeTone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral' | 'info';

export function Badge({ label, tone = 'brand' }: { label: string; tone?: BadgeTone }) {
  const [fill, ink] = {
    brand: [color.tint, color.dark],
    success: [color.successSoft, '#14532D'],
    warning: [color.warningSoft, '#78350F'],
    danger: [color.dangerSoft, color.danger],
    neutral: [color.subtle, color.muted],
    info: ['#DBEAFE', '#1D4ED8'],
  }[tone];
  return (
    <View
      style={{
        backgroundColor: fill,
        borderRadius: 99,
        paddingHorizontal: 8,
        paddingVertical: 3,
        alignSelf: 'flex-start',
      }}
    >
      <Text style={{ fontFamily: font.semibold, fontSize: 12, color: ink }}>{label}</Text>
    </View>
  );
}

export type BtnKind =
  | 'primary'
  | 'success'
  | 'secondary'
  | 'soft'
  | 'white'
  | 'ghost'
  | 'dark'
  | 'danger'
  | 'dangerOutline';

export function Btn({
  label,
  onPress,
  kind = 'primary',
  icon,
  disabled,
  height = 48,
  full = true,
  style,
}: {
  label: string;
  onPress?: () => void;
  kind?: BtnKind;
  icon?: IconName;
  disabled?: boolean;
  height?: number;
  full?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const look = {
    primary: { fill: color.brand, ink: 'white', edge: color.brand },
    secondary: { fill: color.white, ink: 'ink', edge: color.border },
    soft: { fill: color.soft, ink: 'brand', edge: color.soft },
    white: { fill: color.white, ink: 'brand', edge: color.white },
    ghost: { fill: 'transparent', ink: 'brand', edge: 'transparent' },
    dark: { fill: color.ink, ink: 'white', edge: color.ink },
    success: { fill: color.success, ink: 'white', edge: color.success },
    danger: { fill: color.dangerStrong, ink: 'white', edge: color.dangerStrong },
    dangerOutline: { fill: color.white, ink: 'danger', edge: '#FCA5A5' },
  }[kind] as { fill: string; ink: ColorName; edge: string };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={[
        {
          backgroundColor: look.fill,
          borderColor: look.edge,
          borderWidth: 1,
          borderRadius: 12,
          height,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          opacity: disabled ? 0.5 : 1,
          alignSelf: full ? 'stretch' : 'auto',
        },
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={18} tint={look.ink} /> : null}
      <Text style={{ fontFamily: font.bold, fontSize: 15, color: color[look.ink] }}>{label}</Text>
    </Pressable>
  );
}

export function IconBtn({
  icon,
  onPress,
  label,
  size = 44,
}: {
  icon: IconName;
  onPress?: () => void;
  label: string;
  size?: number;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        width: size,
        height: size,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: color.line,
        backgroundColor: color.white,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={icon} size={20} />
    </Pressable>
  );
}

export function AppBar({
  title,
  greeting,
  onBack,
  backLabel = 'Back',
  right,
}: {
  title: string;
  greeting?: string;
  onBack?: () => void;
  backLabel?: string;
  right?: ReactNode;
}) {
  return (
    <Row gap={12} style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12 }}>
      {onBack ? <IconBtn icon="back" label={backLabel} onPress={onBack} /> : null}
      <View style={{ flex: 1, gap: 2 }}>
        {greeting ? (
          <T size={12} tint="muted">
            {greeting}
          </T>
        ) : null}
        <T f="heading" size={greeting ? 24 : 20} lines={1}>
          {title}
        </T>
      </View>
      {right}
    </Row>
  );
}

export function LinkText({
  label,
  onPress,
  size = 13,
}: {
  label: string;
  onPress: () => void;
  size?: number;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8}>
      <T f="semibold" size={size} tint="brand">
        {label}
      </T>
    </Pressable>
  );
}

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
  maxLength,
  autoFocus,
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
  maxLength?: number;
  autoFocus?: boolean;
}) {
  const align = useAlign();
  return (
    <View style={{ gap: 4, width: '100%' }}>
      {label ? (
        <T f="semibold" size={12} tint="label">
          {label}
        </T>
      ) : null}
      <Row gap={8}>
        {prefix ? (
          <View
            style={{
              height: 48,
              borderWidth: 1,
              borderColor: color.border,
              borderRadius: 10,
              paddingHorizontal: 12,
              justifyContent: 'center',
            }}
          >
            <T f="semibold" size={15}>
              {prefix}
            </T>
          </View>
        ) : null}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={color.faint}
          keyboardType={keyboard}
          secureTextEntry={secure}
          multiline={multiline}
          maxLength={maxLength}
          autoFocus={autoFocus}
          autoCapitalize="none"
          testID={label}
          accessibilityLabel={label ?? placeholder}
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: multiline ? 88 : 48,
            borderWidth: error ? 2 : 1,
            borderColor: error ? color.dangerStrong : color.border,
            borderRadius: 10,
            paddingHorizontal: 12,
            paddingVertical: multiline ? 12 : 0,
            fontFamily: font.regular,
            fontSize: 16,
            color: color.ink,
            backgroundColor: color.white,
            textAlign: align,
            textAlignVertical: multiline ? 'top' : 'center',
          }}
        />
      </Row>
      {error ? (
        <T size={12} tint="danger">
          {error}
        </T>
      ) : hint ? (
        <T size={12} tint="muted">
          {hint}
        </T>
      ) : null}
    </View>
  );
}

export function Notice({
  children,
  tone = 'soft',
}: {
  children: ReactNode;
  tone?: 'soft' | 'warning' | 'danger';
}) {
  const [fill, ink] = {
    soft: [color.soft, 'dark'],
    warning: [color.warningSoft, 'warning'],
    danger: [color.dangerSoft, 'danger'],
  }[tone] as [string, ColorName];
  return (
    <View style={{ backgroundColor: fill, borderRadius: 10, padding: 12, width: '100%' }}>
      <T size={13} tint={ink} lh={1.35}>
        {children}
      </T>
    </View>
  );
}

export function QuickAction({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        flex: 1,
        backgroundColor: color.white,
        borderWidth: 1,
        borderColor: color.line,
        borderRadius: 14,
        paddingVertical: 12,
        paddingHorizontal: 4,
        alignItems: 'center',
        gap: 6,
      }}
    >
      <Icon name={icon} size={22} tint="brand" />
      <T f="semibold" size={12} center>
        {label}
      </T>
    </Pressable>
  );
}

export function Segmented<V extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: V; label: string }[];
  value: V;
  onChange: (value: V) => void;
}) {
  return (
    <Row
      gap={0}
      style={{
        backgroundColor: color.subtle,
        borderRadius: 10,
        padding: 3,
        height: 44,
        width: '100%',
      }}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(option.value)}
            style={{
              flex: 1,
              height: '100%',
              borderRadius: 8,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: on ? color.white : 'transparent',
            }}
          >
            <T f={on ? 'semibold' : 'regular'} size={13} tint={on ? 'ink' : 'muted'} center>
              {option.label}
            </T>
          </Pressable>
        );
      })}
    </Row>
  );
}

export function Stepper({
  value,
  onChange,
  min = 1,
  max = 20,
  suffix,
  compact,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  suffix?: string;
  compact?: boolean;
}) {
  const step = (by: number) => onChange(Math.min(max, Math.max(min, value + by)));
  const knob = (text: string, by: number, off: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={text === '+' ? 'Increase' : 'Decrease'}
      disabled={off}
      onPress={() => step(by)}
      style={{
        width: 36,
        height: 36,
        borderRadius: 8,
        backgroundColor: color.subtle,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: off ? 0.4 : 1,
      }}
    >
      <T size={18} center>
        {text}
      </T>
    </Pressable>
  );
  return (
    <Row
      style={{
        borderWidth: 1,
        borderColor: color.border,
        borderRadius: 10,
        paddingHorizontal: 4,
        height: 44,
        flex: compact ? 1 : undefined,
        width: compact ? undefined : '100%',
        justifyContent: 'space-between',
      }}
    >
      {knob('−', -1, value <= min)}
      <T f="bold" size={16} center>
        {suffix ? `${value} ${suffix}` : String(value)}
      </T>
      {knob('+', 1, value >= max)}
    </Row>
  );
}

export function Checkbox({
  on,
  onChange,
  label,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
  label: string;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      onPress={() => onChange(!on)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 6,
          borderWidth: on ? 0 : 1,
          borderColor: color.faint,
          backgroundColor: on ? color.success : color.white,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {on ? <Icon name="check" size={14} tint="white" /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <T size={14}>{label}</T>
      </View>
    </Pressable>
  );
}

export function Toggle({
  on,
  onChange,
  label,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
  label: string;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      onPress={() => onChange(!on)}
      style={{
        width: 44,
        height: 24,
        borderRadius: 12,
        backgroundColor: on ? color.brand : color.border,
        padding: 2,
        alignItems: on ? 'flex-end' : 'flex-start',
      }}
    >
      <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: color.white }} />
    </Pressable>
  );
}

export function Radio({
  on,
  title,
  detail,
  onPress,
  right,
}: {
  on: boolean;
  title: string;
  detail?: string;
  onPress: () => void;
  right?: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        minHeight: 60,
        paddingHorizontal: 13,
        paddingVertical: 12,
        borderRadius: 12,
        borderWidth: on ? 2 : 1,
        borderColor: on ? color.brand : color.line,
        backgroundColor: on ? color.soft : color.white,
        width: '100%',
      }}
    >
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: 10,
          borderWidth: 2,
          borderColor: on ? color.brand : color.border,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {on ? (
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color.brand }} />
        ) : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T f="bold" size={14}>
          {title}
        </T>
        {detail ? (
          <T size={12} tint="muted">
            {detail}
          </T>
        ) : null}
      </View>
      {right}
    </Pressable>
  );
}

export function ListRow({
  icon,
  iconTint = 'brand',
  title,
  detail,
  right,
  onPress,
  last,
}: {
  icon?: IconName;
  iconTint?: ColorName;
  title: string;
  detail?: string;
  right?: ReactNode;
  onPress?: () => void;
  last?: boolean;
}) {
  const body = (
    <Row
      gap={12}
      style={{
        paddingVertical: 12,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: color.line,
      }}
    >
      {icon ? (
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            backgroundColor: color.subtle,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name={icon} size={18} tint={iconTint} />
        </View>
      ) : null}
      <View style={{ flex: 1, gap: 2 }}>
        <T f="semibold" size={14}>
          {title}
        </T>
        {detail ? (
          <T size={12} tint="muted">
            {detail}
          </T>
        ) : null}
      </View>
      {right}
    </Row>
  );
  if (!onPress) {
    return body;
  }
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      {body}
    </Pressable>
  );
}

export function Dots({ count, index }: { count: number; index: number }) {
  return (
    <Row gap={6} style={{ justifyContent: 'center' }}>
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={{
            height: 6,
            width: i === index ? 24 : 6,
            borderRadius: 3,
            backgroundColor: i === index ? color.brand : color.border,
          }}
        />
      ))}
    </Row>
  );
}

export function Placeholder({
  label,
  height,
  tone = 'subtle',
}: {
  label: string;
  height: number;
  tone?: 'subtle' | 'tint';
}) {
  return (
    <View
      style={{
        height,
        width: '100%',
        borderRadius: 10,
        backgroundColor: tone === 'tint' ? color.tint : color.subtle,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <T f="semibold" size={12} tint={tone === 'tint' ? 'dark' : 'muted'} center>
        {label}
      </T>
    </View>
  );
}

export type Tab = { key: string; label: string; icon: IconName };

export function TabBar({
  tabs,
  active,
  onPress,
}: {
  tabs: Tab[];
  active: string;
  onPress: (key: string) => void;
}) {
  return (
    <Row
      gap={0}
      style={{
        height: 72,
        backgroundColor: color.white,
        borderTopWidth: 1,
        borderTopColor: color.line,
      }}
    >
      {tabs.map((tab) => {
        const on = tab.key === active;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: on }}
            onPress={() => onPress(tab.key)}
            style={{
              flex: 1,
              height: '100%',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 4,
            }}
          >
            <Icon name={tab.icon} size={22} tint={on ? 'brand' : 'muted'} />
            <T f={on ? 'bold' : 'medium'} size={11} tint={on ? 'brand' : 'muted'} center>
              {tab.label}
            </T>
          </Pressable>
        );
      })}
    </Row>
  );
}

/** A full screen: optional app bar, a scrolling body and an optional pinned footer. */
export function Shell({
  locale,
  bar,
  footer,
  children,
  tone = 'page',
  gap = 14,
  padX = 20,
  scroll = true,
}: {
  locale: Locale;
  bar?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  tone?: 'page' | 'white';
  gap?: number;
  padX?: number;
  scroll?: boolean;
}) {
  const rtl = direction(locale) === 'rtl';
  const body = (
    <View style={{ flexGrow: 1, gap, paddingHorizontal: padX, paddingTop: 4, paddingBottom: 20 }}>
      {children}
    </View>
  );
  return (
    <AlignProvider locale={locale}>
      <View
        style={{
          flex: 1,
          backgroundColor: tone === 'white' ? color.white : color.page,
          alignItems: 'center',
        }}
      >
        <View style={{ flex: 1, width: '100%', maxWidth: 480, direction: rtl ? 'rtl' : 'ltr' }}>
          {bar}
          {scroll ? (
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={{ flexGrow: 1 }}
              keyboardShouldPersistTaps="handled"
            >
              {body}
            </ScrollView>
          ) : (
            body
          )}
          {footer}
        </View>
      </View>
    </AlignProvider>
  );
}

/** A bottom sheet over a dimmed screen, as in the vacation and delete-account designs. */
export function Sheet({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <View
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: color.scrim,
        justifyContent: 'flex-end',
      }}
    >
      <Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={onClose} />
      <View
        style={{
          backgroundColor: color.white,
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          paddingHorizontal: 24,
          paddingTop: 12,
          paddingBottom: 28,
          gap: 14,
        }}
      >
        <View
          style={{
            alignSelf: 'center',
            width: 40,
            height: 4,
            borderRadius: 2,
            backgroundColor: color.border,
          }}
        />
        {children}
      </View>
    </View>
  );
}

/** A bordered group of MenuRows, as on the Account screen. */
export function MenuList({ children }: { children: ReactNode }) {
  return (
    <View
      style={{
        backgroundColor: color.white,
        borderWidth: 1,
        borderColor: color.line,
        borderRadius: 14,
        overflow: 'hidden',
      }}
    >
      {children}
    </View>
  );
}

export function MenuRow({
  icon,
  title,
  detail,
  onPress,
  last,
  danger,
}: {
  icon: IconName;
  title: string;
  detail?: string;
  onPress: () => void;
  last?: boolean;
  danger?: boolean;
}) {
  const rtl = useAlign() === 'right';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: color.subtle,
      }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 10,
          backgroundColor: danger ? color.dangerPale : color.soft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Icon name={icon} size={18} tint={danger ? 'dangerText' : 'brand'} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T f="semibold" size={14} tint={danger ? 'dangerText' : 'ink'}>
          {title}
        </T>
        {detail ? (
          <T size={12} tint="muted" lines={1}>
            {detail}
          </T>
        ) : null}
      </View>
      {danger ? null : (
        <View style={{ transform: [{ scaleX: rtl ? -1 : 1 }] }}>
          <Icon name="chevron" size={18} tint="faint" />
        </View>
      )}
    </Pressable>
  );
}
