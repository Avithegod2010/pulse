import { useMemo, useState } from 'react';
import { ArrowRight, FolderKanban, Layers, Search, SearchX, X } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { ProjectGlyph } from '../components/icons/Glyphs';
import { EmptyState, HealthPill, cx } from '../components/ui/Ui';
import { projectHref, resourceHref } from '../router';
import { fmtCompact, fmtInt, fmtIstShort, pluralize } from '../lib/format';

export function ProjectsPage() {
  const { model, dataMode, source } = useApp();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  const mapped = model.projects.filter((p) => !p.unmapped);
  const unmapped = model.projects.find((p) => p.unmapped);
  const shown = useMemo(() => {
    if (!q) return mapped;
    return mapped.filter((p) => (p.name + ' ' + p.tagline + ' ' + p.description + ' ' + p.workers.map((w) => w.name).join(' ')).toLowerCase().includes(q));
  }, [mapped, q]);
  const unmappedShown = unmapped && (!q || 'unmapped'.includes(q) || [...unmapped.workers, ...unmapped.kv, ...unmapped.d1].some((r) => r.name.toLowerCase().includes(q)));
  const totalCount = mapped.length + (unmapped ? 1 : 0);

  return (
    <div className="page projects-page">
      <div className="page-head">
        <div className="page-head-main">
          <h1 className="page-title">Projects</h1>
          <p className="page-sub">Search and inspect your Cloudflare projects, Workers and bindings.</p>
        </div>
        <div className="page-head-actions">
          <span className={cx('data-source-chip', dataMode === 'demo' ? 'is-demo' : 'is-snapshot')}>{source.label}</span>
        </div>
      </div>

      <div className="toolbar-row">
        <div className="field projects-search">
          <span className="field-icon">
            <Search size={18} aria-hidden="true" />
          </span>
          <input
            className="input"
            type="search"
            placeholder="Search projects or Worker names…"
            aria-label="Search projects"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button type="button" className="field-clear" aria-label="Clear project search" onClick={() => setQuery('')}>
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        <span className="toolbar-count" aria-live="polite">
          {q ? `${shown.length + (unmappedShown ? 1 : 0)} of ${totalCount} ${pluralize(totalCount, 'project')}` : `${totalCount} ${pluralize(totalCount, 'project')}`}
        </span>
      </div>

      {shown.length === 0 && !unmappedShown ? (
        <div className="card">
          <EmptyState
            icon={<SearchX size={22} aria-hidden="true" />}
            title={`No projects match "${query.trim()}"`}
            action={
              <button type="button" className="btn btn-secondary" onClick={() => setQuery('')}>
                Clear search
              </button>
            }
          >
            Try a project name such as Portfolio, Peek, FlagMaster or MCP Atlas, or search for a Worker name.
          </EmptyState>
        </div>
      ) : (
        <div className="project-index-grid">
          {shown.map((p) => (
            <a key={p.id} className="card project-index-card" href={projectHref(p.id)}>
              <div className="project-index-top">
                <span className="proj-tile proj-tile-lg" style={{ background: p.color }} aria-hidden="true">
                  <ProjectGlyph icon={p.icon} size={24} />
                </span>
                <div className="project-index-title-wrap">
                  <h2 className="project-index-name">{p.name}</h2>
                  <HealthPill health={p.health} label={p.healthLabel} />
                </div>
                <ArrowRight size={19} aria-hidden="true" className="project-index-arrow" />
              </div>
              <p className="project-index-desc">{p.description}</p>
              <p className="project-index-stack">{p.stackLabel}</p>
              <div className="project-index-stats">
                <div>
                  <div className="pis-value">{p.workersCount}</div>
                  <div className="pis-label">{pluralize(p.workersCount, 'Worker')}</div>
                </div>
                <div>
                  <div className="pis-value">{fmtCompact(p.requests)}</div>
                  <div className="pis-label">Requests</div>
                </div>
                <div>
                  <div className={cx('pis-value', p.errors > 0 && 'text-danger-strong')}>{fmtInt(p.errors)}</div>
                  <div className="pis-label">{pluralize(p.errors, 'Error')}</div>
                </div>
                <div>
                  <div className="pis-value pis-value-sm">{p.lastDeploy ? fmtIstShort(p.lastDeploy.deployedAt) : '—'}</div>
                  <div className="pis-label">Last deploy (IST)</div>
                </div>
              </div>
              <div className="project-index-foot">
                <HealthPill health={p.health} label={p.healthReason} className="project-index-reason" />
              </div>
            </a>
          ))}

          {unmappedShown && unmapped && (
            <a className="card project-index-card project-index-unmapped" href={resourceHref('kv:legacy-notes-cache').split('?')[0] + '?group=unmapped'}>
              <div className="project-index-top">
                <span className="proj-tile proj-tile-lg project-tile-muted" aria-hidden="true">
                  <FolderKanban size={24} />
                </span>
                <div className="project-index-title-wrap">
                  <h2 className="project-index-name">{mapped.length > 0 ? 'Unmapped resources' : 'Unmapped (no project match)'}</h2>
                  <span className="health health-unknown">
                    <span className="health-dot" aria-hidden="true" />
                    <span>Preserved, not linked</span>
                  </span>
                </div>
                <ArrowRight size={19} aria-hidden="true" className="project-index-arrow" />
              </div>
              <p className="project-index-desc">
                {unmapped.workers.length + unmapped.kv.length + unmapped.d1.length} {pluralize(unmapped.workers.length + unmapped.kv.length + unmapped.d1.length, 'resource')} could not be matched to a project. They stay visible in Resources so nothing is hidden or dropped.
              </p>
              <div className="project-index-stats">
                <div>
                  <div className="pis-value">{unmapped.workers.length}</div>
                  <div className="pis-label">{pluralize(unmapped.workers.length, 'Worker')}</div>
                </div>
                <div>
                  <div className="pis-value">{unmapped.kv.length}</div>
                  <div className="pis-label">KV namespaces</div>
                </div>
                <div>
                  <div className="pis-value">{unmapped.d1.length}</div>
                  <div className="pis-label">D1 databases</div>
                </div>
                <div>
                  <div className="pis-value pis-value-sm">
                    <Layers size={15} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
                    Resources
                  </div>
                  <div className="pis-label">Open the filtered list</div>
                </div>
              </div>
            </a>
          )}
        </div>
      )}
    </div>
  );
}
