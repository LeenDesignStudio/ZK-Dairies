import { t } from '@zk/i18n';
import { Body, Button, Field, Title } from '@zk/mobile-ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { createElement } from 'react';
import { Linking, Platform } from 'react-native';
import { ApiError, request } from '../../src/api';
import { Page } from '../../src/frame';
import { useLocale } from '../../src/locale';
import { readSession } from '../../src/session';
import { deviceStore } from '../../src/store';

type Stop = { id: string; name: string; address: string; instructions: string; product: string; qty: number; status: string };

export default function StopScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const [stop, setStop] = useState<Stop | null>(null);
  const [code, setCode] = useState('');
  const [proofKind, setProofKind] = useState<'PHOTO' | 'SIGNATURE'>('PHOTO');
  const [error, setError] = useState('');

  const token = async () => {
    const session = await readSession(deviceStore());
    if (!session) {
      router.replace('/');
      return null;
    }
    return session.accessToken;
  };

  useEffect(() => {
    void token()
      .then(async (access) => {
        if (!access || id.length === 0) {
          return;
        }
        const payload = await request(`/run/stops/${id}`, 'GET', access);
        if (isStop(payload)) {
          setStop(payload);
        }
      })
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : t(locale, 'admin.error')));
  }, [id, locale, router]);

  const post = (path: string, body?: unknown) => {
    setError('');
    void token()
      .then((access) => request(path, 'POST', access ?? undefined, body ?? {}))
      .then(async (payload) => {
        if (path.endsWith('/call') && isNumber(payload)) {
          await Linking.openURL(`tel:${payload.number}`);
        }
      })
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : t(locale, 'rider.offline')));
  };

  return (
    <Page locale={locale}>
      <Title>{stop ? stop.name : t(locale, 'admin.loading')}</Title>
      {stop ? <Body>{`${stop.address} · ${stop.product} · ${stop.qty} · ${stop.status}`}</Body> : null}
      {stop && stop.instructions.length > 0 ? <Body>{stop.instructions}</Body> : null}
      <Button label={t(locale, 'rider.otp')} onPress={() => post(`/run/stops/${id}/code`)} />
      <Field label={t(locale, 'rider.code')} value={code} onChangeText={setCode} keyboard="number-pad" />
      <Button label={t(locale, 'rider.deliver')} onPress={() => post(`/run/stops/${id}/deliver`, { kind: 'OTP', code })} />
      <Button
        label={t(locale, 'rider.proof')}
        onPress={() => {
          setProofKind('PHOTO');
          if (Platform.OS !== 'web') {
            void capture(id, 'PHOTO', post);
          }
        }}
      />
      <Button
        label={t(locale, 'rider.signature')}
        onPress={() => {
          setProofKind('SIGNATURE');
          if (Platform.OS !== 'web') {
            void capture(id, 'SIGNATURE', post);
          }
        }}
      />
      {Platform.OS === 'web' ? <WebProof id={id} kind={proofKind} send={post} /> : null}
      <Button label={t(locale, 'rider.nobody')} onPress={() => post(`/run/stops/${id}/fail`, { reason: 'nobody_home' })} />
      <Button label={t(locale, 'rider.refused')} onPress={() => post(`/run/stops/${id}/fail`, { reason: 'refused' })} />
      <Button label={t(locale, 'rider.wrongAddress')} onPress={() => post(`/run/stops/${id}/fail`, { reason: 'wrong_address' })} />
      <Button label={t(locale, 'rider.gate')} onPress={() => post(`/run/stops/${id}/fail`, { reason: 'gate_closed' })} />
      <Button label={t(locale, 'rider.other')} onPress={() => post(`/run/stops/${id}/fail`, { reason: 'other' })} />
      <Button label={t(locale, 'rider.retry')} onPress={() => post(`/run/stops/${id}/retry`)} />
      <Button label={t(locale, 'rider.call')} onPress={() => post(`/run/stops/${id}/call`)} />
      {error.length > 0 ? <Body>{error}</Body> : null}
      <Button label={t(locale, 'rider.back')} onPress={() => router.back()} />
    </Page>
  );
}

async function capture(id: string, kind: 'PHOTO' | 'SIGNATURE', post: (path: string, body?: unknown) => void): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }
  const picker = await import('expo-image-picker');
  const permission = await picker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    return;
  }
  const shot = await picker.launchCameraAsync({ base64: true, quality: 0.4 });
  const asset = shot.canceled ? undefined : shot.assets[0];
  if (!asset?.base64) {
    return;
  }
  post(`/run/stops/${id}/deliver`, { kind, fileBase64: asset.base64, contentType: 'image/jpeg' });
}

function WebProof({
  id,
  kind,
  send,
}: {
  id: string;
  kind: 'PHOTO' | 'SIGNATURE';
  send: (path: string, body?: unknown) => void;
}) {
  return createElement('input', {
    type: 'file',
    accept: 'image/jpeg,image/png,image/webp',
    onChange: (event: Event) => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || !input.files?.[0]) {
        return;
      }
      const file = input.files[0];
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        const base64 = text.includes(',') ? (text.split(',')[1] ?? '') : text;
        send(`/run/stops/${id}/deliver`, { kind, fileBase64: base64, contentType: file.type });
      };
      reader.readAsDataURL(file);
    },
  });
}

function isStop(value: unknown): value is Stop {
  return typeof value === 'object' && value !== null && 'name' in value && 'address' in value;
}

function isNumber(value: unknown): value is { number: string } {
  return typeof value === 'object' && value !== null && 'number' in value && typeof (value as { number: unknown }).number === 'string';
}
