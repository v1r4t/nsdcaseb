import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listProjects } from '../../lib/projects';
import type { Project } from '../../lib/projects';
import { useAsync } from '../lib/useAsync';
import Explorer from '../os/Explorer';
import { Icon } from '../os/icons';
import { Button } from '../os/ui';
import { useMediaQuery } from '../os/useMediaQuery';
import { useWindows } from '../os/WindowManager';

const STATUS_LABEL: Record<Project['status'], string> = {
  active: 'Active build',
  shipped: 'Shipped',
  archived: 'Archived',
};

export default function ProjectsApp({ windowId }: { windowId: string }) {
  const { data, error, loading, reload } = useAsync(listProjects, []);
  const projects = data?.projects ?? [];
  const [status, setStatus] = useState<'all' | Project['status']>('all');
  const [selected, setSelected] = useState<string | null>(null);
  const { openApp } = useWindows();
  const navigate = useNavigate();
  // Matches the breakpoint where the Explorer hides its preview pane.
  const compact = useMediaQuery('(max-width: 720px)');

  const shown = status === 'all' ? projects : projects.filter((project) => project.status === status);
  const project = shown.find((item) => item.id === selected) ?? shown[0];

  const openProject = (id: string) => {
    openApp('projectDetail', { params: { id } });
    navigate(`/projects/${encodeURIComponent(id)}`);
  };

  return (
    <Explorer
      heading="Projects"
      activeKey="projects"
      windowId={windowId}
      statusLeft={loading ? 'Loading…' : `${shown.length} object(s)`}
      statusMiddle="My Computer"
      toolbarExtra={
        <label className="explorer__filter">
          Show:
          <select
            className="select98"
            aria-label="Filter projects by status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as typeof status);
              setSelected(null);
            }}
          >
            <option value="all">All</option>
            <option value="active">Active build</option>
            <option value="shipped">Shipped</option>
            <option value="archived">Archived</option>
          </select>
        </label>
      }
      preview={
        project ? (
          <div className="preview-card">
            <Icon name="chart" size={32} />
            <h2>{project.title}</h2>
            <p className="preview-card__meta">
              {project.author} · {STATUS_LABEL[project.status]}
            </p>
            <p>{project.summary}</p>
            {project.stack.length > 0 && (
              <ul className="preview-tags">
                {project.stack.map((tech) => (
                  <li key={tech}>{tech}</li>
                ))}
              </ul>
            )}
            {project.url && (
              <p>
                <a className="btn98" href={project.url} target="_blank" rel="noreferrer">
                  Open project
                </a>
              </p>
            )}
            <p>
              <Button className="btn98--default" onClick={() => openProject(project.id)}>
                Open case sheet
              </Button>
            </p>
          </div>
        ) : (
          <p>No projects published yet.</p>
        )
      }
    >
      {loading ? (
        <p className="placeholder__hint">Loading projects…</p>
      ) : error ? (
        <div>
          <p className="placeholder__hint">The server did not answer. Try again.</p>
          <Button onClick={reload}>Retry</Button>
        </div>
      ) : shown.length === 0 ? (
        <p className="placeholder__hint">No projects in this view.</p>
      ) : (
        <div className="tiles" role="group" aria-label="Projects">
          {shown.map((item) => (
            <button
              key={item.id}
              type="button"
              className="tile"
              aria-selected={project?.id === item.id}
              onClick={(clickEvent) => {
                // A tap (detail > 0) opens the detail on compact screens, where
                // the preview pane is hidden. Enter/Space activation arrives as
                // a click with detail 0 and must keep selecting, like desktop.
                if (compact && clickEvent.detail > 0) {
                  openProject(item.id);
                  return;
                }
                setSelected(item.id);
              }}
              onDoubleClick={() => openProject(item.id)}
            >
              <Icon name="chart" size={32} />
              <span className="tile__title">{item.title}</span>
              <span className="tile__meta">
                {item.author} · {STATUS_LABEL[item.status]}
              </span>
              <span className="tile__tags">
                {item.stack.map((tech) => (
                  <span className="tile__tag" key={tech}>
                    {tech}
                  </span>
                ))}
              </span>
            </button>
          ))}
        </div>
      )}
    </Explorer>
  );
}
