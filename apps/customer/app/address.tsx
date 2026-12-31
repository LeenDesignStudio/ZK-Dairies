import { Banner, Btn, Chips, Input, Txt, brand } from '@zk/mobile-ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CircleCheck, TriangleAlert } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../src/api';
import { addAddress, checkArea, join, loadAddresses, removeAddress, saveAddress, saveLead, saveNewLead, type Address, type Area } from '../src/client';
import { readDraft, writeOutside } from '../src/draft';
import { PinMap } from '../src/pin-map';
import { PlaceSearch } from '../src/place-search';
import { saveSession } from '../src/session';
import { deviceStore } from '../src/store';
import { Fault, Screen, useAct, useLoad, useWords } from '../src/ui';
import { slotText } from '../src/words';

const LAHORE = { lat: 31.4697, lng: 74.4084 };
type Kind = 'home' | 'office' | 'other';

/** The address step when joining, and the form for adding or changing one later. */
export default function AddressScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : null;
  return id ? <EditAddress id={id} /> : <AddressForm saved={null} />;
}

function EditAddress({ id }: { id: string }) {
  const { w } = useWords();
  const all = useLoad('addresses', loadAddresses);
  const saved = all.data?.find((row) => row.id === id);
  return saved ? <AddressForm key={id} saved={saved} /> : <Screen title={w('cust.address.editTitle')} error={all.error} loading>{null}</Screen>;
}

function AddressForm({ saved }: { saved: Address | null }) {
  const { locale, w } = useWords();
  const router = useRouter();
  const draft = saved ? null : readDraft();
  // House and area are saved as one line, "House 24, Street 7, DHA Phase 5".
  const split = saved ? saved.text.lastIndexOf(',') : -1;
  const [house, setHouse] = useState(saved ? (split > 0 ? saved.text.slice(0, split).trim() : saved.text) : '');
  const [place, setPlace] = useState(saved && split > 0 ? saved.text.slice(split + 1).trim() : '');
  const [notes, setNotes] = useState(saved?.instructions ?? '');
  const names = { home: w('cust.address.home'), office: w('cust.address.office') };
  const [kind, setKind] = useState<Kind>(!saved || saved.label === names.home ? 'home' : saved.label === names.office ? 'office' : 'other');
  const [label, setLabel] = useState(saved && kind === 'other' ? saved.label : '');
  const [at, setAt] = useState(saved ? { lat: Number(saved.lat), lng: Number(saved.lng) } : LAHORE);
  const [moved, setMoved] = useState(false);
  const [area, setArea] = useState<Area | 'outside' | null>(null);
  const { busy, error, act } = useAct();
  const asked = useRef(0);

  useEffect(() => {
    const turn = ++asked.current;
    setArea(null);
    const timer = setTimeout(() => {
      checkArea(at.lat, at.lng)
        .then((found) => turn === asked.current && setArea(found))
        .catch((caught: unknown) => {
          if (turn === asked.current && caught instanceof ApiError && caught.status === 400) {
            setArea('outside');
          }
        });
    }, 300);
    return () => clearTimeout(timer);
  }, [at.lat, at.lng]);

  const text = [house.trim(), place.trim()].filter(Boolean).join(', ');
  const input = { label: kind === 'other' ? label.trim() || w('cust.address.other') : names[kind], text, ...at, instructions: notes.trim() };

  const save = () =>
    act(async () => {
      if (area === 'outside') {
        const lead = { text, area: place.trim(), ...at };
        await (draft ? saveNewLead({ ...lead, signUpToken: draft.signUpToken, name: draft.name }) : saveLead(lead));
        writeOutside({ text, area: place.trim() });
        router.push('/outside');
        return;
      }
      if (draft) {
        const session = await join({ ...input, signUpToken: draft.signUpToken, name: draft.name, email: draft.email, language: draft.language, referralCode: draft.referralCode || undefined });
        await saveSession(deviceStore(), session);
        router.dismissAll();
        router.replace({ pathname: '/pin', params: { joining: '1' } });
        return;
      }
      await (saved ? saveAddress(saved.id, moved ? input : { label: input.label, text: input.text, instructions: input.instructions }) : addAddress(input));
      router.back();
    });

  const slots = area && area !== 'outside' ? (area.slots.length > 1 ? w('cust.address.both') : area.slots.map((slot) => slotText(locale, slot)).join(', ')) : '';
  return (
    <Screen
      plain
      title={w(saved ? 'cust.address.editTitle' : 'cust.address.title')}
      footer={<Btn label={w(area === 'outside' ? 'cust.common.continue' : 'cust.address.save')} onPress={save} disabled={busy || area === null || house.trim().length < 3 || place.trim().length < 2} />}
    >
      {draft ? <Txt v="label" color={brand}>{w('cust.join.step2')}</Txt> : null}
      <PlaceSearch
        near={at}
        onPlace={(found) => {
          setMoved(true);
          setAt({ lat: found.lat, lng: found.lng });
          // The area box takes the place's name when it is still empty; the house line stays the customer's own.
          if (!place.trim()) {
            setPlace(found.title.slice(0, 70));
          }
        }}
      />
      <PinMap
        at={at}
        height={200}
        onMove={(next) => {
          if (Math.abs(next.lat - at.lat) > 0.00001 || Math.abs(next.lng - at.lng) > 0.00001) {
            setMoved(true);
            setAt(next);
          }
        }}
      />
      <Txt v="caption" center>{w('cust.address.drag')}</Txt>
      {area === 'outside' ? (
        <Banner icon={TriangleAlert} tone="warning" text={w('cust.address.outside')} />
      ) : (
        <Banner icon={CircleCheck} text={area ? w('cust.address.inside', { zone: area.name, slots }) : w('cust.address.checking')} />
      )}
      <Input label={w('cust.address.house')} value={house} onChangeText={setHouse} maxLength={120} />
      <Input label={w('cust.address.area')} value={place} onChangeText={setPlace} maxLength={70} />
      <Input label={w('cust.address.notes')} value={notes} onChangeText={setNotes} placeholder={w('cust.address.notesHint')} maxLength={200} />
      <Chips
        even
        options={[
          { value: 'home', label: names.home },
          { value: 'office', label: names.office },
          { value: 'other', label: w('cust.address.other') },
        ]}
        selected={[kind]}
        onToggle={setKind}
      />
      {kind === 'other' ? <Input label={w('cust.address.label')} value={label} onChangeText={setLabel} maxLength={40} /> : null}
      <Fault text={error} />
      {saved && !saved.isDefault ? (
        <>
          <Btn
            kind="secondary"
            label={w('cust.address.makeDefault')}
            disabled={busy}
            onPress={() =>
              act(async () => {
                await saveAddress(saved.id, { isDefault: true });
                router.back();
              })
            }
          />
          {saved.plans === 0 ? (
            <Btn
              kind="dangerLink"
              label={w('cust.address.remove')}
              disabled={busy}
              onPress={() =>
                act(async () => {
                  await removeAddress(saved.id);
                  router.back();
                })
              }
            />
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
