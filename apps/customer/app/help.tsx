import { Btn, Card, Empty, Grow, Input, Link, Row, Txt, muted } from '@zk/mobile-ui';
import Constants from 'expo-constants';
import { ChevronDown, ChevronUp, Headphones, MessageCircle, Phone, Search } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { loadContact } from '../src/client';
import { Screen, useGo, useLoad, useWords } from '../src/ui';

const ANSWERS = [
  { question: 'cust.help.q1', answer: 'cust.help.a1' },
  { question: 'cust.help.q2', answer: 'cust.help.a2' },
  { question: 'cust.help.q3', answer: 'cust.help.a3' },
  { question: 'cust.help.q4', answer: 'cust.help.a4' },
] as const;

export default function HelpScreen() {
  const { w } = useWords();
  const go = useGo();
  const { data } = useLoad('contact', loadContact);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string>(ANSWERS[0].question);
  const wanted = search.trim().toLowerCase();
  const shown = ANSWERS.filter((item) => `${w(item.question)} ${w(item.answer)}`.toLowerCase().includes(wanted));
  const whatsapp = data?.whatsapp?.replace(/\D/g, '');
  return (
    <Screen tab="account" title={w('cust.help.title')}>
      <Input placeholder={w('cust.help.search')} value={search} onChangeText={setSearch} right={<Search size={18} color={muted} />} />
      {shown.length === 0 ? <Empty icon={Search} title={w('cust.help.none')} /> : null}
      {shown.map((item) => {
        const on = open === item.question || wanted.length > 0;
        const Arrow = on ? ChevronUp : ChevronDown;
        return (
          <Card key={item.question} label={w(item.question)} onPress={() => setOpen(on ? '' : item.question)}>
            <Row>
              <Grow>
                <Txt v="strong">{w(item.question)}</Txt>
              </Grow>
              <Arrow size={18} color={muted} />
            </Row>
            {on ? <Txt v="small">{w(item.answer)}</Txt> : null}
          </Card>
        );
      })}
      <Row>
        {whatsapp ? <Btn grow kind="soft" icon={MessageCircle} label={w('cust.help.whatsapp')} onPress={() => void Linking.openURL(`https://wa.me/${whatsapp}`)} /> : null}
        {data?.phone ? <Btn grow kind="secondary" icon={Phone} label={w('cust.help.call')} onPress={() => void Linking.openURL(`tel:${data.phone}`)} /> : null}
      </Row>
      <Btn kind="secondary" icon={Headphones} label={w('cust.help.requests')} onPress={() => go('/support')} />
      <View style={{ alignItems: 'center', gap: 12, paddingTop: 8 }}>
        {data?.privacyUrl ? <Link label={w('cust.help.privacy')} onPress={() => void Linking.openURL(data.privacyUrl ?? '')} /> : null}
        {data?.termsUrl ? <Link label={w('cust.help.terms')} onPress={() => void Linking.openURL(data.termsUrl ?? '')} /> : null}
        <Txt v="caption">{w('cust.help.version', { version: Constants.expoConfig?.version ?? '' })}</Txt>
      </View>
    </Screen>
  );
}
