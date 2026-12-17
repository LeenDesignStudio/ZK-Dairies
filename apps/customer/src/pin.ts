import { deviceStore } from './store';

const PIN_KEY = 'zk.customer.pin';

export function saveDevicePin(pin: string): Promise<void> {
  return deviceStore().set(PIN_KEY, pin);
}

export function readDevicePin(): Promise<string | null> {
  return deviceStore().get(PIN_KEY);
}

export function forgetDevicePin(): Promise<void> {
  return deviceStore().remove(PIN_KEY);
}
