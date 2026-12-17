import { Btn, Grow, Input, Link, PinPad, Row, Toggle, Txt, brand, danger } from '@zk/mobile-ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { loadHome, setPin } from '../src/client';
import { writeDraft } from '../src/draft';
import { forgetDevicePin, saveDevicePin } from '../src/pin';
import { Screen, useAct, useLoad, useWords } from '../src/ui';

/** Step 3 of joining, and the place to change the PIN later. */
export default function PinScreen() {
  const { w } = useWords();
  const router = useRouter();
  const joining = useLocalSearchParams<{ joining?: string }>().joining === '1';
  const home = useLoad('home', loadHome);
  const changing = home.data?.pinSet === true;
  const [current, setCurrent] = useState('');
  const [currentOk, setCurrentOk] = useState(false);
  const [first, setFirst] = useState('');
  const [again, setAgain] = useState('');
  const [device, setDevice] = useState(Platform.OS !== 'web');
  const { error, setError, act } = useAct();

  const leave = () => {
    writeDraft(null);
    if (joining) {
      router.replace('/home');
    } else {
      router.back();
    }
  };
  const restart = () => {
    setFirst('');
    setAgain('');
  };
  const finish = (pin: string) =>
    act(async () => {
      try {
        await setPin(pin, changing ? current : undefined);
      } catch (caught) {
        restart();
        setCurrent('');
        setCurrentOk(false);
        throw caught;
      }
      await (device ? saveDevicePin(pin) : forgetDevicePin());
      leave();
    });

  const asking = changing && !currentOk;
  const heading = asking ? 'cust.pin.current' : first.length === 4 ? 'cust.pin.repeat' : 'cust.pin.create';
  return (
    <Screen plain title={w('cust.pin.title')} onBack={joining ? leave : undefined} loading={!home.data} error={home.data ? '' : home.error}>
      {joining ? <Txt v="label" color={brand}>{w('cust.join.step3')}</Txt> : null}
      <Txt v="h1" center>{w(heading)}</Txt>
      <Txt v="lead" center>{w('cust.pin.lead')}</Txt>
      {asking ? (
        <>
          <Input label={w('cust.pin.row')} value={current} onChangeText={(text) => setCurrent(text.replace(/\D/g, '').slice(0, 6))} keyboard="number-pad" secure />
          <Btn label={w('cust.common.continue')} disabled={current.length < 4} onPress={() => setCurrentOk(true)} />
        </>
      ) : (
        <PinPad
          value={first.length === 4 ? again : first}
          eraseLabel={w('cust.pin.erase')}
          onChange={(next) => {
            setError('');
            if (first.length < 4) {
              setFirst(next);
              return;
            }
            setAgain(next);
            if (next.length === 4) {
              if (next === first) {
                finish(next);
              } else {
                setError(w('cust.pin.mismatch'));
                restart();
              }
            }
          }}
        />
      )}
      {error ? <Txt v="small" center color={danger}>{error}</Txt> : null}
      {Platform.OS === 'web' ? null : (
        <Row>
          <Grow>
            <Txt>{w('cust.pin.device')}</Txt>
          </Grow>
          <Toggle label={w('cust.pin.device')} value={device} onChange={setDevice} />
        </Row>
      )}
      {joining ? (
        <View style={{ alignItems: 'center' }}>
          <Link label={w('cust.outside.home')} onPress={leave} />
        </View>
      ) : null}
    </Screen>
  );
}
