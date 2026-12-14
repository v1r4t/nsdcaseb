import { useNavigate } from 'react-router-dom';
import { listProjects } from '../../lib/projects';
import type { Project } from '../../lib/projects';
import { formatEventDate, listEvents } from '../../lib/events';
import { useAsync } from '../lib/useAsync';
import { Icon } from '../os/icons';
import { Button } from '../os/ui';
import { useWindows } from '../os/WindowManager';

const STATUS_LABEL: Record<Project['status'], string> = {
  active: 'Active build',
  shipped: 'Shipped',
  archived: 'Archived',
};

const CASE_MARKER = /^\s*(problem|build|result)\s*:\s*(.*)$/i;
const CASE_HEADING = /^\s*(problem|build|result)\s*$/i;

interface CaseSection {
  label: string;
  body: string;
}

function parseCaseSections(
  description: string,
): { intro: string; sections: CaseSection[] } | null {
  const lines = description.split(/\r?\n/);
  const intro: string[] = [];
  const sections: CaseSection[] = [];
  let current: CaseSection | null = null;

  for (const line of lines) {
    const match = line.match(CASE_MARKER) ?? line.match(CASE_HEADING);
    if (match) {
      if (current) sections.push(current);
      const raw = match[1] ?? '';
      current = {
        label: raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase(),
        body: (match[2] ?? '').trim(),
      };
      continue;
    }
    if (current) {
      current.body = current.body ? `${current.body}\n${line}` : line;
    } else {
      intro.push(line);
    }
  }
  if (current) sections.push(current);

  const filled = sections.filter((section) => section.body.trim().length > 0);
  if (filled.length < 2) return null;
  return { intro: intro.join('\n').trim(), sections: filled };
}

export default function ProjectDetailApp({ params }: { params?: { id?: string } | null }) {
  const id = params?.id ?? '';
  const { data, error, loading, reload } = useAsync(listProjects, []);
  const projects = data?.projects ?? [];
  const project = projects.find((item) => item.id === id);
  const { data: events } = useAsync(listEvents, []);
  const event = project?.event_id ? events?.events.find((item) => item.id === project.event_id) : null;
  const { openApp } = useWindows();
  const navigate = useNavigate();

  const openEvent = () => {
    if (!event) return;
    openApp('eventDetail', { params: { id: event.id } });
    navigate(`/registrations/${encodeURIComponent(event.id)}`);
  };

  if (loading) {
    return <div className="project"><p className="event__state">Loading project…</p></div>;
  }

  if (error) {
    return (
      <div className="project">
        <div className="event__state">
          <Icon name="error" size={32} />
          <p>Could not load this project.</p>
          <Button onClick={reload}>Retry</Button>
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="project">
        <div className="event__state">
          <Icon name="error" size={32} />
          <p>This project does not exist.</p>
          <Button onClick={() => navigate('/projects')}>Back to projects</Button>
        </div>
      </div>
    );
  }

  const description = project.description.trim();
  const summary = project.summary.trim();
  const caseStructure = description && description !== summary ? parseCaseSections(description) : null;

  return (
    <div className="project">
      <div className="event__body">
        <header className="event__head">
          <p className="event__kicker">
            <Icon name="chart" size={16} /> {STATUS_LABEL[project.status]}
          </p>
          <h1>{project.title}</h1>
          <p className="event__when">{project.author}</p>
        </header>

        <div className="event__grid">
          <div className="event__main">
            {project.cover_url && (
              <img className="event__poster" src={project.cover_url} alt={`${project.title} cover`} />
            )}
            {summary && <p className="project__summary">{summary}</p>}
            {caseStructure ? (
              <>
                {caseStructure.intro && <p className="event__copy">{caseStructure.intro}</p>}
                {caseStructure.sections.map((section) => (
                  <section className="project__case" key={section.label}>
                    <h2>{section.label}</h2>
                    <p className="event__copy">{section.body}</p>
                  </section>
                ))}
              </>
            ) : (
              description && <p className="event__copy">{description}</p>
            )}
          </div>

          <aside className="event__side">
            <dl className="event__facts">
              <div>
                <dt>Status</dt>
                <dd>{STATUS_LABEL[project.status]}</dd>
              </div>
              <div>
                <dt>Author</dt>
                <dd>{project.author}</dd>
              </div>
              {project.stack.length > 0 && (
                <div>
                  <dt>Stack</dt>
                  <dd>{project.stack.join(', ')}</dd>
                </div>
              )}
              {event && (
                <div>
                  <dt>From</dt>
                  <dd>{formatEventDate(event.starts_at)}</dd>
                </div>
              )}
            </dl>

            <div className="event__panel">
              {project.url && (
                <a className="btn98 btn98--default" href={project.url} target="_blank" rel="noreferrer">
                  Open project
                </a>
              )}
              {event && <Button onClick={openEvent}>View event</Button>}
            </div>
          </aside>
        </div>
      </div>
      <div className="event__status">
        <span>{project.title}</span>
        <span>Case sheet</span>
      </div>
    </div>
  );
}
