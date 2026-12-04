'use client';

import { t } from '@zk/i18n';
import { STAFF_ROLES } from '@zk/shared';
import { Stack } from '@zk/ui';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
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
      setError(messageFrom(body));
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
      setError(messageFrom(body));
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
      setError(messageFrom(await response.json().catch(() => null)));
      return;
    }
    await load();
  }

  return (
    <Stack>
      <h1 className="text-2xl font-semibold">{t('en', 'admin.users.title')}</h1>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {users.length === 0 ? <p className="text-muted-foreground">{t('en', 'admin.users.empty')}</p> : null}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left">
              <th className="py-2 pr-3">{t('en', 'admin.users.name')}</th>
              <th className="py-2 pr-3">{t('en', 'admin.users.email')}</th>
              <th className="py-2 pr-3">{t('en', 'admin.users.role')}</th>
              <th className="py-2">{t('en', 'admin.users.active')}</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id} className="border-b">
                <td className="py-2 pr-3">{user.name}</td>
                <td className="py-2 pr-3">{user.email}</td>
                <td className="py-2 pr-3">{user.roles.join(', ')}</td>
                <td className="py-2">
                  <Button variant="outline" onClick={() => void toggle(user)}>
                    {user.active ? t('en', 'admin.users.active') : t('en', 'admin.users.inactive')}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form onSubmit={(event) => void onSubmit(event)} className="grid max-w-md gap-3">
        <input
          className="h-9 rounded-md border border-input bg-background px-3"
          placeholder={t('en', 'admin.users.name')}
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
        />
        <input
          className="h-9 rounded-md border border-input bg-background px-3"
          type="email"
          placeholder={t('en', 'admin.users.email')}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
        <input
          className="h-9 rounded-md border border-input bg-background px-3"
          type="password"
          placeholder={t('en', 'admin.users.password')}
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
        <Button type="submit">{t('en', 'admin.users.create')}</Button>
      </form>
    </Stack>
  );
}
