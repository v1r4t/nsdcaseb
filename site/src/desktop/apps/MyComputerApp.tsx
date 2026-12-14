import { useAuth } from '../../lib/auth';
import { listEvents } from '../../lib/events';
import { listMedia } from '../../lib/media';
import { listProjects } from '../../lib/projects';
import { CLUB } from '../data/club';
import { useAsync } from '../lib/useAsync';
import { Icon } from '../os/icons';

interface Counts {
  events: number | null;
  projects: number | null;
  albums: number | null;
}

async function loadCounts(): Promise<Counts> {
  const [events, projects, media] = await Promise.allSettled([
    listEvents(),
    listProjects(),
    listMedia(),
  ]);

  return {
    events: events.status === 'fulfilled' ? events.value.events.length : null,
    projects: projects.status === 'fulfilled' ? projects.value.projects.length : null,
    albums: media.status === 'fulfilled' ? media.value.albums.length : null,
  };
}

function count(value: number | null): string {
  return value === null ? '—' : String(value).padStart(3, '0');
}

export default function MyComputerApp() {
  const { user } = useAuth();
  const { data } = useAsync(loadCounts, []);

  return (
    <div className="sysprops">
      <div className="sysprops__head">
        <Icon name="computer" size={48} />
        <div>
          <h1>My Computer</h1>
          <p>NSDC 96 · Build 2026.12</p>
        </div>
      </div>
      <dl className="sysprops__list">
        <div>
          <dt>Registered to</dt>
          <dd>
            {CLUB.name}, {CLUB.chapter}
          </dd>
        </div>
        <div>
          <dt>Founded</dt>
          <dd>{CLUB.founded}</dd>
        </div>
        <div>
          <dt>Location</dt>
          <dd>{CLUB.location}</dd>
        </div>
        <div>
          <dt>Events</dt>
          <dd>{count(data?.events ?? null)}</dd>
        </div>
        <div>
          <dt>Projects</dt>
          <dd>{count(data?.projects ?? null)}</dd>
        </div>
        <div>
          <dt>Albums</dt>
          <dd>{count(data?.albums ?? null)}</dd>
        </div>
        <div>
          <dt>Signed in</dt>
          <dd>{user ? `${user.name} (${user.role})` : 'Guest session'}</dd>
        </div>
      </dl>
      <p className="sysprops__note">
        Live chapter computer. Counts come from the same API as the public site;
        a dash means the server did not answer, not zero.
      </p>
    </div>
  );
}
