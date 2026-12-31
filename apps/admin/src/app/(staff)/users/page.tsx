'use client';

import { ROLE_PERMISSIONS, STAFF_ROLES, type Permission, type StaffRole } from '@zk/shared';
import { Plus } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';
import { usePaged } from '@/components/kit';

const box = 'h-10 w-full rounded-xl border border-[#E2E9E5] bg-white px-3 text-sm text-[#0E2218]';
const panel = 'rounded-2xl border border-[#E2E9E5] bg-white p-5';

type StaffUser = {
  id: string;
  email: string;
  name: string;
  active: boolean;
  totpEnabled: boolean;
  lastActive: string | null;
  roles: string[];
  team: string | null;
  branch: string | null;
};

type RoleAccess = { code: string; permissions: string[] };

const AREAS: { label: 'admin.users.dispatch' | 'admin.users.billingArea' | 'admin.users.closeDay' | 'admin.users.inbox' | 'admin.users.settingsArea'; write: Permission; read: Permission | null }[] = [
  { label: 'admin.users.dispatch', write: 'deliveries.write', read: 'deliveries.read' },
  { label: 'admin.users.billingArea', write: 'billing.write', read: 'billing.read' },
  { label: 'admin.users.closeDay', write: 'billing.write', read: null },
  { label: 'admin.users.inbox', write: 'support.write', read: 'support.read' },
  { label: 'admin.users.settingsArea', write: 'users.write', read: 'users.read' },
];

export default function UsersPage() {
  const { call, session } = useSession();
  const { locale, t } = useLocale();
  const canWrite = session?.user.permissions.includes('users.write') ?? false;
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [access, setAccess] = useState<RoleAccess[]>([]);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<StaffRole>('VIEWER');

  async function load(): Promise<void> {
    const [usersResponse, rolesResponse] = await Promise.all([call('/users'), call('/roles')]);
    const usersBody: unknown = await usersResponse.json().catch(() => null);
    if (!usersResponse.ok || !Array.isArray(usersBody)) {
      setError(messageFrom(locale, usersBody));
      return;
    }
    setError('');
    setUsers(usersBody as StaffUser[]);
    const rolesBody: unknown = await rolesResponse.json().catch(() => null);
    if (rolesResponse.ok && Array.isArray(rolesBody)) {
      setAccess(rolesBody.flatMap((row) => {
        if (typeof row !== 'object' || row === null) {
          return [];
        }
        const roleRow = row as { code?: unknown; permissions?: unknown };
        if (typeof roleRow.code !== 'string' || !Array.isArray(roleRow.permissions)) {
          return [];
        }
        return [{ code: roleRow.code, permissions: roleRow.permissions.filter((item): item is string => typeof item === 'string') }];
      }));
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const response = await call('/users', { method: 'POST', body: JSON.stringify({ name, email, password, role }) });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, body));
      return;
    }
    setName('');
    setEmail('');
    setPassword('');
    setCreating(false);
    await load();
  }

  async function savePlace(user: StaffUser, team: string, branch: string): Promise<void> {
    const response = await call(`/users/${user.id}`, { method: 'PATCH', body: JSON.stringify({ team: team.trim(), branch: branch.trim() }) });
    if (!response.ok) {
      setError(messageFrom(locale, await response.json().catch(() => null)));
      return;
    }
    await load();
  }

  async function toggle(user: StaffUser): Promise<void> {
    const response = await call(`/users/${user.id}`, { method: 'PATCH', body: JSON.stringify({ active: !user.active }) });
    if (!response.ok) {
      setError(messageFrom(locale, await response.json().catch(() => null)));
      return;
    }
    await load();
  }

  const chosen = users.find((user) => user.id === selected) ?? null;

  const page = usePaged(users);
  return (
    <div>
      {canWrite ? (
        <Button className="absolute end-8 top-8" onClick={() => setCreating((open) => !open)}>
          <Plus className="size-4" />
          {t('admin.users.create')}
        </Button>
      ) : null}
      {error ? <p className="mb-3 text-sm text-destructive">{error}</p> : null}
      {creating && canWrite ? (
        <form onSubmit={(event) => void onSubmit(event)} className={`${panel} mb-4 grid gap-2 sm:grid-cols-2`}>
          <input className={box} placeholder={t('admin.users.name')} value={name} onChange={(event) => setName(event.target.value)} required />
          <input className={box} type="email" placeholder={t('admin.users.email')} value={email} onChange={(event) => setEmail(event.target.value)} required />
          <input className={box} type="password" placeholder={t('admin.users.password')} value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} required />
          <select className={box} value={role} onChange={(event) => setRole(event.target.value as StaffRole)}>
            {STAFF_ROLES.map((item) => (
              <option key={item} value={item}>{roleName(item, t)}</option>
            ))}
          </select>
          <Button className="sm:col-span-2 sm:justify-self-start" type="submit">{t('admin.users.create')}</Button>
        </form>
      ) : null}
      <section className={panel}>
        <h2 className="mb-3 text-base font-semibold text-[#0E2218]">{t('admin.users.teamTitle')}</h2>
        {users.length === 0 ? <p className="text-sm text-[#4A5A52]">{t('admin.users.empty')}</p> : null}
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead>
              <tr className="border-b border-[#E2E9E5] text-xs text-[#4A5A52]">
                <th className="py-2 pe-3 font-medium">{t('admin.users.name')}</th>
                <th className="py-2 pe-3 font-medium">{t('admin.users.role')}</th>
                <th className="py-2 pe-3 font-medium">{t('admin.users.lastActive')}</th>
                <th className="py-2 pe-3 font-medium">{t('admin.users.twoStep')}</th>
                <th className="py-2 font-medium">{t('admin.users.status')}</th>
              </tr>
            </thead>
            <tbody>
              {page.shown.map((user) => (
                <tr key={user.id} className={`border-b border-[#E2E9E5] ${selected === user.id ? 'bg-[#EAF5EE]' : ''}`}>
                  <td className="py-3 pe-3">
                    <button type="button" className="flex items-center gap-3 text-start" onClick={() => setSelected((current) => current === user.id ? '' : user.id)}>
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#EAF5EE] text-xs font-semibold text-[#00803A]">{initials(user.name)}</span>
                      <span>
                        <span className="block font-medium text-[#0E2218]">{user.name}</span>
                        <span className="block text-xs text-[#4A5A52]">{user.email}</span>
                      </span>
                    </button>
                  </td>
                  <td className="py-3 pe-3">{user.roles.map((code) => <RolePill key={code} code={code} label={roleName(code, t)} />)}</td>
                  <td className="py-3 pe-3 text-[#4A5A52]">{ago(user.lastActive, t)}</td>
                  <td className="py-3 pe-3">{user.totpEnabled ? t('admin.users.on') : t('admin.users.off')}</td>
                  <td className="py-3">
                    <button
                      type="button"
                      disabled={!canWrite}
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${user.active ? 'bg-[#EAF5EE] text-[#00803A]' : 'bg-[#F3F4F3] text-[#4A5A52]'}`}
                      onClick={() => void toggle(user)}
                    >
                      {user.active ? t('admin.users.active') : t('admin.users.inactive')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {page.pager}
        </div>
        {chosen && canWrite ? <Place user={chosen} onSave={(team, branch) => void savePlace(chosen, team, branch)} teamLabel={t('admin.ops.team')} branchLabel={t('admin.ops.branch')} saveLabel={t('admin.ops.save')} /> : null}
      </section>
      <section className={`${panel} mt-4`}>
        <h2 className="mb-3 text-base font-semibold text-[#0E2218]">{t('admin.users.access')}</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead>
              <tr className="border-b border-[#E2E9E5] text-xs text-[#4A5A52]">
                <th className="py-2 pe-3 font-medium">{t('admin.users.area')}</th>
                {STAFF_ROLES.map((code) => (
                  <th key={code} className="py-2 pe-3 font-medium">{roleName(code, t)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {AREAS.map((area) => (
                <tr key={area.label} className="border-b border-[#E2E9E5]">
                  <td className="py-3 pe-3 font-medium text-[#0E2218]">{t(area.label)}</td>
                  {STAFF_ROLES.map((code) => (
                    <td key={code} className="py-3 pe-3 text-[#4A5A52]">{accessLabel(permissionsFor(code, access), area.write, area.read, t)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Place({ user, onSave, teamLabel, branchLabel, saveLabel }: { user: StaffUser; onSave: (team: string, branch: string) => void; teamLabel: string; branchLabel: string; saveLabel: string }) {
  const [team, setTeam] = useState(user.team ?? '');
  const [branch, setBranch] = useState(user.branch ?? '');
  return (
    <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
      <input className={box} value={team} placeholder={teamLabel} onChange={(event) => setTeam(event.target.value)} />
      <input className={box} value={branch} placeholder={branchLabel} onChange={(event) => setBranch(event.target.value)} />
      <Button variant="outline" onClick={() => onSave(team, branch)}>{saveLabel}</Button>
    </div>
  );
}

function RolePill({ code, label }: { code: string; label: string }) {
  const tone = code === 'SUPER_ADMIN'
    ? 'bg-[#0E2218] text-white'
    : code === 'SUPPORT_AGENT'
      ? 'bg-[#F3E8FF] text-[#7C3AED]'
      : code === 'VIEWER'
        ? 'bg-[#F3F4F3] text-[#4A5A52]'
        : 'bg-[#EAF5EE] text-[#00803A]';
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${tone}`}>{label}</span>;
}

function roleName(code: string, translate: (key: 'admin.roles.SUPER_ADMIN' | 'admin.roles.OPS_MANAGER' | 'admin.roles.DISPATCHER' | 'admin.roles.BILLING' | 'admin.roles.SUPPORT_AGENT' | 'admin.roles.VIEWER') => string): string {
  switch (code) {
    case 'SUPER_ADMIN':
      return translate('admin.roles.SUPER_ADMIN');
    case 'OPS_MANAGER':
      return translate('admin.roles.OPS_MANAGER');
    case 'DISPATCHER':
      return translate('admin.roles.DISPATCHER');
    case 'BILLING':
      return translate('admin.roles.BILLING');
    case 'SUPPORT_AGENT':
      return translate('admin.roles.SUPPORT_AGENT');
    case 'VIEWER':
      return translate('admin.roles.VIEWER');
    default:
      return code;
  }
}

function permissionsFor(code: StaffRole, access: RoleAccess[]): readonly string[] {
  return access.find((role) => role.code === code)?.permissions ?? ROLE_PERMISSIONS[code];
}

function accessLabel(permissions: readonly string[], write: string, read: string | null, translate: (key: 'admin.users.edit' | 'admin.users.view') => string): string {
  if (permissions.includes(write)) {
    return translate('admin.users.edit');
  }
  if (read !== null && permissions.includes(read)) {
    return translate('admin.users.view');
  }
  return '—';
}

function initials(name: string): string {
  const letters = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? '');
  return letters.join('').toUpperCase();
}

function ago(value: string | null, translate: (key: 'admin.users.now' | 'admin.users.minAgo' | 'admin.users.hrAgo') => string): ReactNode {
  if (value === null) {
    return '—';
  }
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) {
    return '—';
  }
  const minutes = Math.max(0, Math.round((Date.now() - then) / 60000));
  if (minutes < 2) {
    return translate('admin.users.now');
  }
  if (minutes < 60) {
    return `${minutes} ${translate('admin.users.minAgo')}`;
  }
  const hours = Math.round(minutes / 60);
  if (hours < 24) {
    return `${hours} ${translate('admin.users.hrAgo')}`;
  }
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Karachi' }).format(new Date(value));
}
