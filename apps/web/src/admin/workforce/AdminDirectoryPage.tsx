import { useMemo, useState } from 'react';
import { EmployeePhoto } from '../../ess/components/EmployeePhoto';
import { fetchHrEmployees, fetchHrOrg, type HrEmployee } from '../api/workforceApi';
import { Alert, Empty, Loading, Page, Stats, useLoad } from '../kit';

function fullName(person: HrEmployee) {
  return `${person.firstName} ${person.lastName}`.trim();
}

/** Company directory grouped by department, for admins who need to see who sits where. */
export function AdminDirectoryPage() {
  const people = useLoad(fetchHrEmployees);
  const org = useLoad(fetchHrOrg);
  const [search, setSearch] = useState('');
  const [locationId, setLocationId] = useState('');

  const groups = useMemo(() => {
    const term = search.trim().toLowerCase();
    const map = new Map<string, HrEmployee[]>();
    for (const person of people.data ?? []) {
      if (person.status !== 'ACTIVE') continue;
      if (locationId && person.locationId !== locationId) continue;
      if (term && ![fullName(person), person.designation, person.teamName ?? '', person.email].some((part) => part.toLowerCase().includes(term))) continue;
      const key = person.departmentName ?? 'No department';
      map.set(key, [...(map.get(key) ?? []), person]);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [people.data, search, locationId]);

  const shown = groups.reduce((total, [, rows]) => total + rows.length, 0);

  return (
    <Page title="Directory" subtitle="Active people grouped by department.">
      <Stats items={[['Shown', shown], ['Departments', groups.length]]} />
      <div className="la-filters">
        <input type="search" className="la-input" placeholder="Search name, title, team" aria-label="Search directory" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="la-input" aria-label="Location" value={locationId} onChange={(e) => setLocationId(e.target.value)}>
          <option value="">All locations</option>
          {(org.data?.locations ?? []).map((location) => (
            <option key={location.id} value={location.id}>
              {location.name}
            </option>
          ))}
        </select>
      </div>
      <Alert error={people.error} />
      {people.loading && !people.data ? <Loading what="directory" /> : null}
      {!people.loading && groups.length === 0 ? <Empty>No one matches.</Empty> : null}
      {groups.map(([department, rows]) => (
        <section key={department} className="la-panel">
          <div className="la-panel-head">
            <h2>{department}</h2>
            <span className="la-pill">{rows.length}</span>
          </div>
          <div className="la-cards">
            {rows.map((person) => (
              <article key={person.id} className="la-card la-person">
                <EmployeePhoto src={person.photo} name={fullName(person)} size="md" />
                <div>
                  <strong>{fullName(person)}</strong>
                  <small>{person.designation || 'No title'}</small>
                  <small>
                    {[person.teamName, person.locationName].filter(Boolean).join(' · ') || 'No team or location'}
                  </small>
                  <small>{person.email}</small>
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}
    </Page>
  );
}
