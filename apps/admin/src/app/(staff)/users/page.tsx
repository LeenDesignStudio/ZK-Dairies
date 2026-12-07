'use client';

import { STAFF_ROLES } from '@zk/shared';
import { Stack } from '@zk/ui';
import { useEffect, useState, type FormEvent } from 'react';
import { PageHeader, panel } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

type StaffUser = {
  id: string;
  email: string;
  name: string;
  active: boolean;
  roles: string[];
};

export default function UsersPage() {
  const { call } = useSession();
  const { locale, t } = useLocale();
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<(typeof STAFF_ROLES)[number]>('VIEWER');

  async function load(): Promise<void> {
    const response = await call('/users');
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, body));
      return;
    }
    setError('');
    setUsers(body as StaffUser[]);
  }

  useEffect(() => {
    void load();
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const response = await call('/users', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, role }),
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, body));
      return;
    }
    setName('');
    setEmail('');
    setPassword('');
    await load();
  }

  async function toggle(user: StaffUser): Promise<void> {
    const response = await call(`/users/${user.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ active: !user.active }),
    });
    if (!response.ok) {
      setError(messageFrom(locale, await response.json().catch(() => null)));
      return;
    }
    await load();
  }

  return (
    <Stack>
      <PageHeader title={t('admin.users.title')} />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {users.length === 0 ? <p className="text-muted-foreground">{t('admin.users.empty')}</p> : null}
      <div className={`overflow-x-auto ${panel}`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-start">
              <th className="py-2 pe-3">{t('admin.users.name')}</th>
              <th className="py-2 pe-3">{t('admin.users.email')}</th>
              <th className="py-2 pe-3">{t('admin.users.role')}</th>
              <th className="py-2">{t('admin.users.active')}</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id} className="border-b">
                <td className="py-2 pe-3">{user.name}</td>
                <td className="py-2 pe-3">{user.email}</td>
                <td className="py-2 pe-3">{user.roles.join(', ')}</td>
                <td className="py-2">
                  <Button variant="outline" onClick={() => void toggle(user)}>
                    {user.active ? t('admin.users.active') : t('admin.users.inactive')}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form onSubmit={(event) => void onSubmit(event)} className={`grid max-w-md gap-3 ${panel}`}>
        <input
          className="h-9 rounded-md border border-input bg-background px-3"
          placeholder={t('admin.users.name')}
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
        />
        <input
          className="h-9 rounded-md border border-input bg-background px-3"
          type="email"
          placeholder={t('admin.users.email')}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
        <input
          className="h-9 rounded-md border border-input bg-background px-3"
          type="password"
          placeholder={t('admin.users.password')}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          minLength={8}
          required
        />
        <select
          className="h-9 rounded-md border border-input bg-background px-3"
          value={role}
          onChange={(event) => setRole(event.target.value as (typeof STAFF_ROLES)[number])}
        >
          {STAFF_ROLES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <Button type="submit">{t('admin.users.create')}</Button>
      </form>
    </Stack>
  );
}
