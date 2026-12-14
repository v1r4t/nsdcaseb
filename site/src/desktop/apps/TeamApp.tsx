import { useState } from 'react';
import { fetchContent, FALLBACK_CONTENT } from '../../lib/content';
import { CLUB } from '../data/club';
import { useAsync } from '../lib/useAsync';
import { Icon } from '../os/icons';

export default function TeamApp() {
  const { data, loading } = useAsync(fetchContent, []);
  const bearers = (data ?? FALLBACK_CONTENT).bearers;
  const [selected, setSelected] = useState<string | null>(null);
  const person = bearers.find((item) => item.id === selected) ?? bearers[0];

  return (
    <div className="contacts">
      <h1 className="sr-only">Team</h1>
      <div className="contacts__body">
        <div className="contacts__list" aria-label="Team members">
          <p className="contacts__group">
            <Icon name="user" size={16} />
            <span>Office bearers</span>
          </p>
          {loading ? (
            <p className="contacts__note">Loading…</p>
          ) : (
            <ul>
              {bearers.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className="contacts__item"
                    aria-pressed={person?.id === item.id}
                    onClick={() => setSelected(item.id)}
                  >
                    <Icon name="user" size={16} />
                    <span className="contacts__item-text">
                      <span className="contacts__name">{item.name}</span>
                      <span className="contacts__role">{item.role}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <section className="contacts__details" aria-label="Contact details">
          {person ? (
            <>
              <div className="contacts__card-head">
                <Icon name="user" size={48} />
                <div>
                  <h2>{person.name}</h2>
                  <p>{person.role}</p>
                </div>
              </div>
              <dl className="contacts__fields">
                <div>
                  <dt>Name</dt>
                  <dd>{person.name}</dd>
                </div>
                <div>
                  <dt>Role</dt>
                  <dd>{person.role}</dd>
                </div>
                {person.cohort && (
                  <div>
                    <dt>Cohort</dt>
                    <dd>{person.cohort}</dd>
                  </div>
                )}
                <div>
                  <dt>Chapter</dt>
                  <dd>{CLUB.chapter}</dd>
                </div>
                {person.links.length > 0 && (
                  <div>
                    <dt>Links</dt>
                    <dd>
                      {person.links.map((link, index) => (
                        <span key={link.url}>
                          {index > 0 && ' · '}
                          <a href={link.url} target="_blank" rel="noreferrer">
                            {link.label}
                          </a>
                        </span>
                      ))}
                    </dd>
                  </div>
                )}
              </dl>
            </>
          ) : (
            <p>No office bearers published yet.</p>
          )}
        </section>
      </div>
      <div className="contacts__status" role="status">
        <span>{loading ? 'Loading…' : `${bearers.length} contact(s)`}</span>
        <span>Address Book</span>
      </div>
    </div>
  );
}
