export type ActivityItem = {
  id: string;
  title: string;
  detail?: string;
  time?: string;
};

export function ActivityFeed({ items }: { items: ActivityItem[] }) {
  if (!items.length) {
    return <p className="ess-muted">Nothing to show yet.</p>;
  }
  return (
    <ul className="admin-feed">
      {items.map((item) => (
        <li key={item.id} className="admin-feed-item">
          <p className="admin-feed-title">{item.title}</p>
          {item.time ? <p className="admin-feed-time">{item.time}</p> : null}
          {item.detail ? <p className="admin-feed-detail">{item.detail}</p> : null}
        </li>
      ))}
    </ul>
  );
}
