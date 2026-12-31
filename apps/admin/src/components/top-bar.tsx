'use client';

import { ChevronDown, Inbox, LogOut } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { initialsOf, useLoad, useWords } from '@/lib/page';

/** Close a popover on a click outside it or on Escape. */
function useDismiss(open: boolean, box: RefObject<HTMLElement | null>, close: () => void): void {
  useEffect(() => {
    if (!open) {
      return;
    }
    const onDown = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) {
        close();
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        close();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, box, close]);
}

/** The inbox, with how many chats are waiting for a person. Checks again every minute. */
export function InboxButton() {
  const { w, number } = useWords();
  const { data, reload } = useLoad<{ waiting?: unknown[] }>('/support');
  useEffect(() => {
    const timer = setInterval(() => void reload(), 60_000);
    return () => clearInterval(timer);
  }, [reload]);
  const waiting = Array.isArray(data?.waiting) ? data.waiting.length : 0;
  const label = w('admin.top.inbox', { count: number(waiting) });
  return (
    <Link href="/support" aria-label={label} title={label} className="relative flex size-10 items-center justify-center rounded-xl text-[#4A5A52] transition-colors hover:bg-[#F2F6F4] hover:text-[#0E2218]">
      <Inbox className="size-5" />
      {waiting > 0 ? (
        <span className="absolute -end-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#D92D20] px-1 text-[11px] font-semibold text-white ring-2 ring-white">{waiting > 99 ? '99+' : number(waiting)}</span>
      ) : null}
    </Link>
  );
}

/** The signed-in person, with a menu holding their email and sign out. */
export function ProfileMenu({ name, email, role, signOutLabel, onSignOut }: { name: string; email: string; role: string; signOutLabel: string; onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(() => setOpen(false)).current;
  useDismiss(open, box, close);
  const initials = initialsOf(name);
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`flex items-center gap-2.5 rounded-xl py-1 ps-1 pe-2.5 transition-colors ${open ? 'bg-[#EEF3F0]' : 'hover:bg-[#F2F6F4]'}`}
      >
        <span className="flex size-9 items-center justify-center rounded-full bg-gradient-to-br from-[#00803A] to-[#0A5A2C] text-xs font-semibold text-white">{initials}</span>
        <span className="hidden min-w-0 text-start leading-tight xl:block">
          <span className="block max-w-40 truncate text-sm font-semibold text-[#0E2218]">{name}</span>
          <span className="block max-w-40 truncate text-xs text-[#6B7A72]">{role}</span>
        </span>
        <ChevronDown className={`size-4 text-[#6B7A72] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open ? (
        <div role="menu" className="absolute end-0 top-full z-30 mt-2 w-72 overflow-hidden rounded-xl border border-[#E2E9E5] bg-white shadow-lg shadow-[#0E2218]/10">
          <div className="flex items-center gap-3 bg-gradient-to-br from-[#F2F8F4] to-white px-4 py-4">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#00803A] to-[#0A5A2C] text-sm font-semibold text-white">{initials}</span>
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-semibold text-[#0E2218]">{name}</span>
              <span className="block truncate text-xs text-[#6B7A72]">{email}</span>
              <span className="mt-1.5 inline-block rounded-full bg-[#E6F2EA] px-2 py-0.5 text-[11px] font-medium text-[#00803A]">{role}</span>
            </span>
          </div>
          <div className="border-t border-[#EEF3F0] p-1.5">
            <button type="button" role="menuitem" onClick={onSignOut} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-[#B42318] hover:bg-[#FEF3F2]">
              <LogOut className="size-4" />
              {signOutLabel}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
