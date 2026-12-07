'use client';

import { SelectField, Stack, TextField } from '@zk/ui';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { useLocale } from '@/lib/locale';
import { messageFrom, useSession } from '@/lib/session';

type Template = {
  id: string;
  name: string;
  language: 'EN' | 'UR';
  variables: string[];
  approved: boolean;
};

export default function TemplatesPage() {
  const { call } = useSession();
  const { locale, t } = useLocale();
  const [rows, setRows] = useState<Template[]>([]);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [language, setLanguage] = useState<'EN' | 'UR'>('EN');
  const [variables, setVariables] = useState('');
  const [approved, setApproved] = useState(true);

  async function load(): Promise<void> {
    const response = await call('/message-templates');
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, body));
      return;
    }
    setError('');
    setRows(body as Template[]);
  }

  useEffect(() => {
    void load();
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const response = await call('/message-templates', {
      method: 'POST',
      body: JSON.stringify({
        name,
        language,
        variables: variables
          .split(',')
          .map((item) => item.trim())
          .filter((item) => item.length > 0),
        approved,
      }),
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, body));
      return;
    }
    setName('');
    setVariables('');
    await load();
  }

  async function toggle(row: Template): Promise<void> {
    const response = await call(`/message-templates/${row.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ approved: !row.approved }),
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      setError(messageFrom(locale, body));
      return;
    }
    await load();
  }

  return (
    <Stack>
      <h1 className="text-3xl font-semibold tracking-tight text-[#0F1B2D]">{t('admin.templates.title')}</h1>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {rows.length === 0 ? <p className="text-muted-foreground">{t('admin.templates.empty')}</p> : null}
      <div className="overflow-x-auto">
        <table className="w-full text-start text-sm">
          <thead>
            <tr className="border-b text-start">
              <th className="py-2 pe-3">{t('admin.templates.name')}</th>
              <th className="py-2 pe-3">{t('admin.templates.language')}</th>
              <th className="py-2 pe-3">{t('admin.templates.variables')}</th>
              <th className="py-2">{t('admin.templates.approved')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b">
                <td className="py-2 pe-3">{row.name}</td>
                <td className="py-2 pe-3">{row.language}</td>
                <td className="py-2 pe-3">{row.variables.join(', ')}</td>
                <td className="py-2">
                  <Button type="button" variant="outline" onClick={() => void toggle(row)}>
                    {row.approved ? t('admin.templates.yes') : t('admin.templates.no')}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form onSubmit={(event) => void onSubmit(event)} className="grid max-w-md gap-3">
        <TextField
          label={t('admin.templates.name')}
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
        />
        <SelectField
          label={t('admin.templates.language')}
          value={language}
          onChange={(event) => setLanguage(event.target.value === 'UR' ? 'UR' : 'EN')}
        >
          <option value="EN">EN</option>
          <option value="UR">UR</option>
        </SelectField>
        <TextField
          label={t('admin.templates.variables')}
          value={variables}
          onChange={(event) => setVariables(event.target.value)}
          placeholder="name, amount"
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={approved} onChange={(event) => setApproved(event.target.checked)} />
          {t('admin.templates.approved')}
        </label>
        <Button type="submit">{t('admin.templates.create')}</Button>
      </form>
    </Stack>
  );
}
