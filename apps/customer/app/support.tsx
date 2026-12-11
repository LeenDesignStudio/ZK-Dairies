import { t } from '@zk/i18n';
import { AppBar, Badge, color, Icon, Row, T } from '@zk/mobile-ui';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import type { MessageKey } from '@zk/i18n';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { remember } from '../src/cache';
import { authed, loadChat, sendChat, type Chat } from '../src/client';
import { fault, useToken } from '../src/gate';
import { useLocale } from '../src/locale';
import { deviceStore } from '../src/store';
import { fill, toneFor } from '../src/ui';

function sameDay(a: Date, b: Date): boolean {
  return a.toDateString() === b.toDateString();
}

// App 19 · Support chat
export default function SupportScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const token = useToken();
  const [chat, setChat] = useState<Chat | null>(null);
  const [body, setBody] = useState('');
  const [cached, setCached] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (!token) {
      return;
    }
    let active = true;
    void remember(deviceStore(), 'support', () => authed(loadChat))
      .then((result) => {
        if (active) {
          setChat(result.value);
          setCached(result.cached);
        }
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(fault(caught));
        }
      });
    return () => {
      active = false;
    };
  }, [token, tick]);

  const send = () => {
    const text = body.trim();
    if (!token || text.length === 0) {
      return;
    }
    setBusy(true);
    setError('');
    void authed((access) => sendChat(access, text))
      .then(() => {
        setBody('');
        setTick(tick + 1);
      })
      .catch((caught: unknown) => setError(fault(caught)))
      .finally(() => setBusy(false));
  };

  const ticket =
    chat?.tickets.find((item) => item.status !== 'CLOSED' && item.status !== 'RESOLVED') ??
    chat?.tickets[0];
  const messages = [...(chat?.messages ?? [])].sort((a, b) => a.at.localeCompare(b.at));
  const today = new Date();
  const dayFormat = new Intl.DateTimeFormat(locale === 'ur' ? 'ur-PK' : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  return (
    <View style={{ flex: 1, backgroundColor: color.white }}>
      <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center', flex: 1 }}>
        <AppBar
          title={t(locale, 'cx.chat.title')}
          greeting={
            ticket
              ? fill(locale, 'cx.chat.ticket', {
                  id: ticket.id.slice(-5).toUpperCase(),
                  subject: ticket.subject,
                })
              : undefined
          }
          onBack={() => router.back()}
          backLabel={t(locale, 'app.back')}
          right={
            ticket ? (
              <Badge
                label={t(locale, `cx.ticket.${ticket.status}` as MessageKey)}
                tone={ticket.status === 'OPEN' ? 'warning' : toneFor(ticket.status)}
              />
            ) : undefined
          }
        />
        <ScrollView
          ref={scroll}
          style={{ flex: 1, backgroundColor: color.subtle }}
          contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 8, gap: 10 }}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
        >
          {cached ? (
            <T size={12} tint="muted" center>
              {t(locale, 'cx.chat.offline')}
            </T>
          ) : null}
          {messages.length === 0 ? (
            <View
              style={{
                alignSelf: 'flex-start',
                maxWidth: '80%',
                backgroundColor: color.white,
                borderRadius: 14,
                borderBottomLeftRadius: 4,
                paddingHorizontal: 12,
                paddingVertical: 10,
                gap: 2,
              }}
            >
              <T f="bold" size={11} tint="brand">
                {t(locale, 'cx.chat.agent')}
              </T>
              <T size={14} lh={1.4}>
                {t(locale, 'cx.chat.new')}
              </T>
            </View>
          ) : null}
          {messages.map((message, index) => {
            const at = new Date(message.at);
            const previous = index > 0 ? new Date(messages[index - 1]?.at ?? '') : null;
            const showDay = !previous || !sameDay(previous, at);
            const mine = message.direction === 'INBOUND';
            return (
              <View key={message.id} style={{ gap: 10 }}>
                {showDay ? (
                  <View style={{ alignItems: 'center' }}>
                    <T f="semibold" size={11} tint="label">
                      {sameDay(at, today) ? t(locale, 'cx.chat.today') : dayFormat.format(at)}
                    </T>
                  </View>
                ) : null}
                <View
                  style={{
                    alignSelf: mine ? 'flex-end' : 'flex-start',
                    maxWidth: '80%',
                    backgroundColor: mine ? color.brand : color.white,
                    borderRadius: 14,
                    borderBottomRightRadius: mine ? 4 : 14,
                    borderBottomLeftRadius: mine ? 14 : 4,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    gap: 2,
                  }}
                >
                  {mine ? null : (
                    <T f="bold" size={11} tint="brand">
                      {t(locale, 'cx.chat.agent')}
                    </T>
                  )}
                  <T size={14} lh={1.4} tint={mine ? 'white' : 'ink'}>
                    {message.body}
                  </T>
                </View>
              </View>
            );
          })}
          {error.length > 0 ? (
            <T size={13} tint="danger" center>
              {error}
            </T>
          ) : null}
        </ScrollView>
        <Row
          gap={8}
          style={{
            backgroundColor: color.white,
            borderTopWidth: 1,
            borderTopColor: color.line,
            paddingHorizontal: 12,
            paddingTop: 10,
            paddingBottom: 24,
          }}
        >
          <TextInput
            value={body}
            onChangeText={setBody}
            placeholder={t(locale, 'cx.chat.placeholder')}
            placeholderTextColor={color.faint}
            onSubmitEditing={send}
            maxLength={1000}
            style={{
              flex: 1,
              height: 44,
              borderWidth: 1,
              borderColor: color.border,
              borderRadius: 12,
              paddingHorizontal: 12,
              fontFamily: 'Inter_400Regular',
              fontSize: 14,
              color: color.ink,
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(locale, 'cx.chat.send')}
            disabled={busy || body.trim().length === 0}
            onPress={send}
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              backgroundColor: color.brand,
              opacity: busy || body.trim().length === 0 ? 0.5 : 1,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="send" size={20} tint="white" />
          </Pressable>
        </Row>
      </View>
    </View>
  );
}
