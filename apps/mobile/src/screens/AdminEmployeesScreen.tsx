import { useEffect, useMemo, useState } from 'react';
import { Text, useColorScheme } from 'react-native';
import { Avatar, Card, EmptyNote, Field, Insights, Screen, StatusChip } from '@/components/ui';
import { brand, useThemeColors } from '@/constants/theme';
import { fetchAdminEmployees } from '@/lib/adminApi';
import type { HrEmployee } from '@/lib/hrApi';

/** Admin's employee directory. Editing happens on the web admin portal. */
export function AdminEmployees() {
  const scheme = useColorScheme();
  const colors = useThemeColors(scheme);
  const [people, setPeople] = useState<HrEmployee[]>([]);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAdminEmployees()
      .then((rows) => {
        setPeople(rows);
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load employees.'))
      .finally(() => setLoading(false));
  }, []);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return people;
    return people.filter((person) =>
      [person.firstName, person.lastName, person.email, person.employeeCode, person.designation, person.departmentName ?? '']
        .join(' ')
        .toLowerCase()
        .includes(needle),
    );
  }, [people, query]);

  return (
    <Screen title="Employees" back>
      <Insights
        items={[
          ['Total', people.length],
          ['Active', people.filter((person) => person.status === 'ACTIVE').length],
          ['Disabled', people.filter((person) => person.status !== 'ACTIVE').length],
        ]}
      />
      <Field label="Search" value={query} onChangeText={setQuery} placeholder="Name, email, code, department" autoCapitalize="none" />
      {error ? <Text style={{ color: brand.danger }}>{error}</Text> : null}
      {loading ? <EmptyNote text="Loading employees…" /> : null}
      {!loading && rows.length === 0 ? <EmptyNote text="No one matches." /> : null}
      {rows.map((person) => (
        <Card key={person.id}>
          <Avatar name={`${person.firstName} ${person.lastName}`} />
          <Text style={{ color: colors.text, fontWeight: '800' }}>
            {person.firstName} {person.lastName}
          </Text>
          <StatusChip status={person.status === 'ACTIVE' ? 'Active' : 'Disabled'} />
          <Text style={{ color: colors.textSecondary }}>
            {person.employeeCode} · {person.designation || 'No title'}
          </Text>
          <Text style={{ color: colors.textSecondary }}>
            {[person.departmentName, person.locationName].filter(Boolean).join(' · ') || 'No department'}
          </Text>
          <Text style={{ color: colors.textSecondary }}>{person.email}</Text>
        </Card>
      ))}
    </Screen>
  );
}
