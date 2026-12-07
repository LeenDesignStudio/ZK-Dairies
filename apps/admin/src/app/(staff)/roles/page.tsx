'use client';

import { PERMISSIONS, type Permission } from '@zk/shared';
import { Stack } from '@zk/ui';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

type RoleRow = {
  id: string;
  code: string;
  name: string;
  permissions: Permission[];
};

export default function RolesPage() {
  const { call } = useSession();
  const { locale, t } = useLocale();
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');

  useEffect(() => {
    void (async () => {
      const response = await call('/roles');
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setError(messageFrom(locale, body));
        return;
      }
      setRoles(body as RoleRow[]);
    })();
  }, [call]);

  function toggle(code: string, permission: Permission): void {
    setRoles((current) =>
      current.map((role) => {
        if (role.code !== code) {
          return role;
        }
        const has = role.permissions.includes(permission);
        return {
          ...role,
          permissions: has
            ? role.permissions.filter((item) => item !== permission)
            : [...role.permissions, permission],
        };
      }),
    );
  }

  async function save(role: RoleRow): Promise<void> {
    setSaved('');
    const response = await call(`/roles/${role.code}/permissions`, {
      method: 'PUT',
      body: JSON.stringify({ permissions: role.permissions }),
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, body));
      return;
    }
    setError('');
    setSaved(t('admin.saved'));
  }

  return (
    <Stack>
      <h1 className="text-3xl font-semibold tracking-tight text-[#0F1B2D]">{t('admin.roles.title')}</h1>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {saved ? <p className="text-sm text-muted-foreground">{saved}</p> : null}
      {roles.map((role) => (
        <section key={role.id} className="rounded-md border p-4">
          <h2 className="font-medium">{role.name}</h2>
          {role.code === 'SUPER_ADMIN' ? (
            <p className="mt-2 text-sm text-muted-foreground">{t('admin.roles.locked')}</p>
          ) : (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {PERMISSIONS.map((permission) => (
                <label key={permission} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={role.permissions.includes(permission)}
                    onChange={() => toggle(role.code, permission)}
                  />
                  {permission}
                </label>
              ))}
              <Button className="mt-2 w-fit" onClick={() => void save(role)}>
                {t('admin.roles.save')}
              </Button>
            </div>
          )}
        </section>
      ))}
    </Stack>
  );
}
