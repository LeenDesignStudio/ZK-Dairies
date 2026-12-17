import type { MessageKey } from '@zk/i18n';
import { Avatar, Btn, Card, CheckRow, Chips, Grow, Input, Link, Row, Sheet, Txt } from '@zk/mobile-ui';
import { useState } from 'react';
import { View } from 'react-native';
import { addFamily, loadFamily, removeFamily, saveFamily, type Family } from '../src/client';
import { fullPhone, nicePhone } from '../src/phone';
import { Fault, Screen, Section, useAct, useLoad, useWords } from '../src/ui';

const LIMIT = 5;
const RELATIONS = [
  { value: 'SPOUSE', label: 'cust.family.spouse' },
  { value: 'PARENT', label: 'cust.family.parent' },
  { value: 'CHILD', label: 'cust.family.child' },
  { value: 'HELPER', label: 'cust.family.helper' },
  { value: 'OTHER', label: 'cust.family.other' },
] as const satisfies readonly { value: string; label: MessageKey }[];
type Relation = (typeof RELATIONS)[number]['value'];

export default function FamilyScreen() {
  const { w } = useWords();
  const { data, error, offline, reload } = useLoad('family', loadFamily);
  const [editing, setEditing] = useState<Family | null>(null);
  const relation = (value: string) => {
    const known = RELATIONS.find((item) => item.value === value);
    return known ? w(known.label) : value;
  };
  return (
    <Screen tab="account" title={w('cust.family.title')} error={error} loading={!data} offline={offline}>
      {data?.map((row) => (
        <Card key={row.id}>
          <Row>
            <Avatar name={row.name} size={40} />
            <Grow>
              <Txt v="strong">{row.name}</Txt>
              <Txt v="small">{[relation(row.relation), nicePhone(row.phone)].filter(Boolean).join(' · ')}</Txt>
              <Txt v="caption">{[row.notify ? w('cust.family.gets') : '', row.canReceive ? w('cust.family.can') : ''].filter(Boolean).join(' · ')}</Txt>
            </Grow>
            {offline ? null : <Link label={w('cust.common.edit')} onPress={() => setEditing(row)} />}
          </Row>
        </Card>
      ))}
      {data && !offline ? (
        data.length < LIMIT ? (
          <>
            <Section>{w('cust.family.add')}</Section>
            <ContactForm key={data.length} contact={null} onDone={reload} />
          </>
        ) : (
          <Txt v="small" center>{w('cust.family.limit')}</Txt>
        )
      ) : null}
      {editing ? <EditSheet contact={editing} onClose={() => setEditing(null)} onDone={reload} /> : null}
    </Screen>
  );
}

function EditSheet({ contact, onClose, onDone }: { contact: Family; onClose: () => void; onDone: () => void }) {
  const { locale, w } = useWords();
  return (
    <Sheet open onClose={onClose} title={w('cust.family.edit')} locale={locale} closeLabel={w('cust.common.close')}>
      <ContactForm
        contact={contact}
        onDone={() => {
          onDone();
          onClose();
        }}
      />
    </Sheet>
  );
}

function ContactForm({ contact, onDone }: { contact: Family | null; onDone: () => void }) {
  const { w } = useWords();
  const [name, setName] = useState(contact?.name ?? '');
  const [phone, setPhone] = useState('');
  const [relation, setRelation] = useState<Relation | null>(RELATIONS.find((item) => item.value === contact?.relation)?.value ?? null);
  const [notify, setNotify] = useState(contact?.notify ?? true);
  const [canReceive, setCanReceive] = useState(contact?.canReceive ?? true);
  const { busy, error, act } = useAct();
  const full = fullPhone(phone);
  return (
    <View style={{ gap: 12 }}>
      <Input label={w('cust.family.name')} value={name} onChangeText={setName} maxLength={80} />
      {contact ? null : <Input label={w('cust.login.phone')} prefix="+92" value={phone} onChangeText={setPhone} keyboard="phone-pad" placeholder="300 123 4567" maxLength={16} />}
      <Txt v="label">{w('cust.family.relation')}</Txt>
      <Chips options={RELATIONS.map((item) => ({ value: item.value, label: w(item.label) }))} selected={relation ? [relation] : []} onToggle={setRelation} />
      <CheckRow label={w('cust.family.send')} value={notify} onChange={setNotify} />
      <CheckRow label={w('cust.family.can')} value={canReceive} onChange={setCanReceive} />
      <Fault text={error} />
      <Btn
        label={w(contact ? 'cust.common.saveChanges' : 'cust.family.submit')}
        disabled={busy || name.trim().length < 2 || (!contact && !full)}
        onPress={() =>
          act(async () => {
            const input = { name: name.trim(), notify, canReceive, ...(relation ? { relation } : {}) };
            await (contact ? saveFamily(contact.id, input) : addFamily({ ...input, phone: full ?? '' }));
            onDone();
          })
        }
      />
      {contact ? (
        <Btn
          kind="dangerLink"
          label={w('cust.common.remove')}
          disabled={busy}
          onPress={() =>
            act(async () => {
              await removeFamily(contact.id);
              onDone();
            })
          }
        />
      ) : null}
    </View>
  );
}
