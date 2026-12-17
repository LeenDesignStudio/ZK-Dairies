'use client';

import { messages, type MessageKey } from '@zk/i18n';
import { PERMISSIONS, groupStaff, type Permission } from '@zk/shared';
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

const known = (key: string): key is MessageKey => key in messages.en;

export default function RolesPage() {
  const { call } = useSession();
  const { locale, t } = useLocale();
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [places, setPlaces] = useState<{ team: string; branch: string; people: { id: string; name: string; role: string }[] }[]>([]);

  useEffect(() => {
    void (async () => {
      const response = await call('/roles');
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setError(messageFrom(locale, body));
        return;
      }
      setRoles(body as RoleRow[]);
      const users = await call('/users');
      const listed: unknown = await users.json().catch(() => null);
      if (users.ok && Array.isArray(listed)) {
        setPlaces(groupStaff(listed.flatMap((row) => {
          if (typeof row !== 'object' || row === null) {
            return [];
          }
          const person = row as { id?: unknown; name?: unknown; team?: unknown; branch?: unknown; roles?: unknown };
          const role = Array.isArray(person.roles) && typeof person.roles[0] === 'string' ? person.roles[0] : '';
          if (typeof person.id !== 'string' || typeof person.name !== 'string') {
            return [];
          }
          return [{ id: person.id, name: person.name, role, team: typeof person.team === 'string' ? person.team : null, branch: typeof person.branch === 'string' ? person.branch : null }];
        })));
      }
    })();
  }, [call]);

  // Role names and the shared "Unassigned" come from data in English; show them in the reader's language.
  const roleName = (code: string, fallback: string) => {
    const key = `admin.roles.${code}`;
    return known(key) ? t(key) : fallback;
  };
  const placeName = (value: string) => (value === 'Unassigned' ? t('admin.roles.unassigned') : value);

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
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {saved ? <p className="text-sm text-muted-foreground">{saved}</p> : null}
      <section className="rounded-md border p-4">
        <h2 className="font-medium">{t('admin.roles.byPlace')}</h2>
        {places.map((place) => (
          <p key={`${place.team}-${place.branch}`} className="mt-2 text-sm">
            {placeName(place.team)} · {placeName(place.branch)} · {place.people.map((person) => `${person.name} (${roleName(person.role, person.role)})`).join(', ')}
          </p>
        ))}
      </section>
      {roles.map((role) => (
        <section key={role.id} className="rounded-md border p-4">
          <h2 className="font-medium">{roleName(role.code, role.name)}</h2>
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
