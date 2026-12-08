import { t } from '@zk/i18n';
import { Body, Button, Field, Title } from '@zk/mobile-ui';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { remember } from '../src/cache';
import { authed, loadChat, sendChat, type Chat } from '../src/client';
import { Page } from '../src/frame';
import { Back, fault, useToken } from '../src/gate';
import { statusLabel } from '../src/labels';
import { useLocale } from '../src/locale';
import { deviceStore } from '../src/store';

export default function SupportScreen() {
  const { locale } = useLocale();
  const token = useToken();
  const [chat, setChat] = useState<Chat | null>(null);
  const [body, setBody] = useState('');
  const [cached, setCached] = useState(false);
  const [error, setError] = useState('');

  const reload = () => {
    void remember(deviceStore(), 'support', () => authed(loadChat))
      .then((result) => {
        setChat(result.value);
        setCached(result.cached);
      })
      .catch((caught: unknown) => setError(fault(caught)));
  };

  useEffect(() => {
    if (!token) {
      return;
    }
    let active = true;
    void remember(deviceStore(), 'support', () => authed(loadChat))
      .then((result) => {
        if (!active) {
          return;
        }
        setChat(result.value);
        setCached(result.cached);
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(fault(caught));
        }
      });
    return () => {
      active = false;
    };
  }, [token]);

  const send = () => {
    if (!token || body.trim().length === 0) {
      return;
    }
    setError('');
    void authed((access) => sendChat(access, body))
      .then(() => {
        setBody('');
        reload();
      })
      .catch((caught: unknown) => setError(fault(caught)));
  };

  return (
    <Page locale={locale}>
      <Title>{t(locale, 'app.nav.support')}</Title>
      <Body>{t(locale, 'app.ticketLead')}</Body>
      {cached ? <Body>{t(locale, 'app.cached')}</Body> : null}
      {chat?.tickets.map((ticket) => (
        <Text key={ticket.id} style={{ fontSize: 18, color: '#0E2218', marginBottom: 8 }}>
          {`${ticket.subject} · ${statusLabel(locale, ticket.status)}`}
        </Text>
      ))}
      {chat?.messages.map((message) => (
        <Text key={message.id} style={{ fontSize: 18, color: '#0E2218', marginBottom: 8 }}>
          {message.body}
        </Text>
      ))}
      <Field label={t(locale, 'app.ticket')} value={body} onChangeText={setBody} />
      {error.length > 0 ? <Body>{error}</Body> : null}
      <Button label={t(locale, 'app.send')} onPress={send} />
      <Back locale={locale} />
    </Page>
  );
}
