import { useState } from 'react';
import { fetchContent, FALLBACK_CONTENT } from '../../lib/content';
import { useAsync } from '../lib/useAsync';
import { readableDate } from '../lib/text';
import Explorer from '../os/Explorer';
import { Icon } from '../os/icons';

export default function AchievementsApp({ windowId }: { windowId: string }) {
  const { data, loading } = useAsync(fetchContent, []);
  const achievements = (data ?? FALLBACK_CONTENT).achievements;
  const [selected, setSelected] = useState<string | null>(null);
  const achievement = achievements.find((item) => item.id === selected) ?? achievements[0];

  return (
    <Explorer
      heading="Achievements"
      activeKey="achievements"
      windowId={windowId}
      statusLeft={loading ? 'Loading…' : `${achievements.length} object(s)`}
      statusMiddle="My Computer"
      preview={
        achievement ? (
          <div className="preview-card">
            <Icon name="chart" size={32} />
            <h2>{achievement.title}</h2>
            <p className="preview-card__meta">{readableDate(achievement.date) || 'NSDC'}</p>
            <p>{achievement.description}</p>
          </div>
        ) : (
          <p>No achievements published yet.</p>
        )
      }
    >
      {loading ? (
        <p className="placeholder__hint">Loading achievements…</p>
      ) : achievements.length === 0 ? (
        <p className="placeholder__hint">No achievements published yet.</p>
      ) : (
        <table className="details">
          <caption className="sr-only">Achievements</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Title</th>
            </tr>
          </thead>
          <tbody>
            {achievements.map((item) => (
              <tr
                key={item.id}
                tabIndex={0}
                aria-selected={achievement?.id === item.id}
                onClick={() => setSelected(item.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setSelected(item.id);
                  }
                }}
              >
                <td>{readableDate(item.date) || '—'}</td>
                <td>
                  <Icon name="chart" size={16} /> {item.title}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Explorer>
  );
}
