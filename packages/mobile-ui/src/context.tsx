import type { Locale } from '@zk/i18n';
import { createContext, useContext, type ReactNode } from 'react';
import { textAlignFor } from './align';

const Align = createContext<'left' | 'right'>('left');

export function AlignProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <Align.Provider value={textAlignFor(locale)}>{children}</Align.Provider>;
}

export function useAlign(): 'left' | 'right' {
  return useContext(Align);
}
