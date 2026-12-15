import { useMemo, useRef, useState } from 'react';
import {
  Boxes,
  ChevronRight,
  CircleCheck,
  CircleX,
  Clock,
  CodeXml,
  Copy,
  Database,
  ExternalLink,
  GitBranch,
  Layers,
  Link2,
  List,
  Network,
  Rocket,
  ScrollText,
  Server,
  TriangleAlert,
  User,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { useElementWidth } from '../hooks/useMediaQuery';
import { copyToClipboard } from '../hooks/download';
import { CodeBlock } from '../components/ui/CodeBlock';
import { ReportMenu } from '../components/ReportMenu';
import { ActionMenu, MenuSelect } from '../components/ui/Menu';
import { ProjectGlyph } from '../components/icons/Glyphs';
import { Badge, Button, CopyButton, EmptyState, Segmented, cx } from '../components/ui/Ui';
import { incidentHref, navigate, projectHref, resourceHref, type ProjectTab, type Route } from '../router';
import {
  fmtDay,
  fmtDuration,
  fmtInt,
  fmtIstDateTime,
  fmtIstShort,
  fmtIstWeekdayLong,
  pluralize,
  utcDateOf,
} from '../lib/format';
import { envLabel, type ResourceRow, type WorkspaceModel } from '../lib/derive';
import type { BindingDef, DeploymentDef, ProjectMeta, ResourceEnv, TopologyDef, TopologyNodeDef, WorkspaceMeta } from '../lib/types';

type ProjectRoute = Extract<Route, { name: 'project' }>;

const TABS: { key: ProjectTab; label: string }[] = [
  { key: 'summary', label: 'Summary' },
  { key: 'deployments', label: 'Deployments' },
  { key: 'bindings', label: 'Bindings' },
  { key: 'logs', label: 'Logs' },
];

function envMatches(resEnv: ResourceEnv, filter: 'production' | 'preview'): boolean {
  return filter === 'preview' ? resEnv === 'preview' : resEnv !== 'preview';
}

function isDemoHostname(hostname: string): boolean {
  return hostname.endsWith('.example') || hostname.includes('pulse-demo.example');
}

export function ProjectDetailPage({ route }: { route: ProjectRoute }) {
  const { model, meta, source, dataMode, isMobile, isTablet, pushToast } = useApp();
  const { id, tab, env, node } = route;
  const project = model.projects.find((p) => p.id === id);

  const [deployQuery, setDeployQuery] = useState('');

  const workerMeta = useMemo(() => {
    const map = new Map<string, { env: ResourceEnv }>();
    if (meta) for (const w of meta.workers) map.set(w.name, { env: w.env });
    return map;
  }, [meta]);

  const data = useMemo(() => {
    if (!project) return null;
    const envWorkers = project.workers.filter((w) => envMatches(w.env, env));
    const envDeployments = model.deployments
      .filter((d) => d.projectId === project.id && d.env === env)
      .sort((a, b) => Date.parse(b.deployedAt) - Date.parse(a.deployedAt));
    const envBindings = model.bindings.filter((b) => b.projectId === project.id && b.env === env);

    let topologyEnv: TopologyDef | null = env === 'production' ? model.topology[project.id] ?? null : null;
    if (env === 'preview') {
      const previewWorkers = project.workers.filter((w) => w.env === 'preview');
      if (previewWorkers.length > 0) {
        topologyEnv = {
          columns: [
            [{ id: 'visitors', kind: 'visitors', label: 'Visitors', sublabel: 'web · HTTPS' }],
            previewWorkers.map((w) => ({
              id: w.id,
              kind: 'worker' as const,
              refName: w.name,
              label: w.name,
              sublabel: 'Preview Worker',
              env: 'preview' as const,
            })),
          ],
          edges: previewWorkers.map((w, i) => ({ id: 'e-preview-' + i, from: 'visitors', to: w.id, label: 'HTTPS', inferred: true })),
        };
      }
    }
    const inferredTopology = Boolean(topologyEnv && topologyEnv.edges.some((e) => e.inferred)) || !meta;

    const envIncidents = model.incidents.filter((inc) => {
      if (inc.projectId !== project.id) return false;
      if (inc.kind === 'usage') return false;
      const wEnv = inc.workerName ? workerMeta.get(inc.workerName)?.env ?? 'unknown' : 'unknown';
      return envMatches(wEnv, env);
    });
    const items = envIncidents.flatMap((inc) =>
      inc.exceptionGroups.length > 0
        ? inc.exceptionGroups.map((g) => ({ message: g.message, count: g.count, lastSeenAt: g.lastSeenAt, incidentId: inc.id }))
        : [{ message: inc.summary, count: inc.occurrences, lastSeenAt: inc.lastSeenAt, incidentId: inc.id }],
    );
    items.sort((a, b) => Date.parse(b.lastSeenAt) - Date.parse(a.lastSeenAt));
    const recentErrors = items.filter((g) => utcDateOf(g.lastSeenAt) === model.window.endDate);
    const earlierErrors = items.filter((g) => utcDateOf(g.lastSeenAt) !== model.window.endDate);
    const errorsLastDay = envWorkers.reduce((a, w) => a + (model.totals.windowEndWorkerErrors[w.name] ?? 0), 0);

    const logEntries = envIncidents.filter((inc) => inc.log != null);


    return {
      envWorkers,
      envDeployments,
      envBindings,
      topologyEnv,
      inferredTopology,
      envIncidents,
      recentErrors,
      earlierErrors,
      errorsLastDay,
      logEntries,
    };
  }, [project, env, model, workerMeta, meta]);

  if (!project || !data) {
    return (
      <div className="page">
        <div className="card">
          <EmptyState
            icon={<Layers size={22} aria-hidden="true" />}
            title="Project not found"
            action={
              <Button variant="primary" onClick={() => navigate('#/projects')}>
                Back to projects
              </Button>
            }
          >
            No project with id “{id}” exists in the current dataset. It may have been imported from a different snapshot or the demo data was restored.
          </EmptyState>
        </div>
      </div>
    );
  }

  const { envWorkers, envDeployments, envBindings, topologyEnv, inferredTopology, recentErrors, earlierErrors, errorsLastDay, logEntries } = data;
  const latestDeploy: DeploymentDef | null = envDeployments[0] ?? null;
  const primaryWorker = envWorkers.find((w) => w.hostnames.length > 0) ?? envWorkers[0] ?? null;
  const primaryHost = primaryWorker?.hostnames[0] ?? null;
  const siteUrl = primaryHost ? `https://${primaryHost}` : null;
  const visitable = Boolean(siteUrl && !isDemoHostname(primaryHost!));
  const selectedNode = node ? findNode(topologyEnv, node) : null;
  const selectedResource = selectedNode ? model.resourceById[selectedNode.id] ?? null : null;
  const hasPreviewData = project.workers.some((w) => w.env === 'preview') || model.deployments.some((d) => d.projectId === project.id && d.env === 'preview');

  const go = (patch: { tab?: ProjectTab; env?: 'production' | 'preview'; node?: string | null }) => {
    const nextTab = patch.tab ?? tab;
    const nextEnv = patch.env ?? env;
    const nextNode = patch.node !== undefined ? patch.node : patch.tab && patch.tab !== tab ? null : node;
    navigate(projectHref(project.id, { tab: nextTab, env: nextEnv, node: nextNode }), { replace: patch.node !== undefined });
  };

  const copy = async (text: string, toast: string) => {
    const ok = await copyToClipboard(text);
    pushToast(ok ? toast : 'Clipboard is unavailable in this browser', ok ? 'success' : 'error');
  };

  const searchDeploys = deployQuery.trim().toLowerCase();
  const filteredDeploys = searchDeploys
    ? envDeployments.filter((d) => (d.version + ' ' + d.message + ' ' + d.workerName + ' ' + d.source).toLowerCase().includes(searchDeploys))
    : envDeployments;

  return (
    <div className="page pd-page">
      {/* ------------------------------- Header ------------------------------ */}
      <div className="pd-head">
        <div className="pd-head-left">
          <span className="pd-tile" style={{ background: `color-mix(in srgb, ${project.color} 16%, transparent)`, color: project.color }} aria-hidden="true">
            <ProjectGlyph icon={project.icon} size={34} />
          </span>
          <div className="pd-head-text">
            <div className="pd-title-row">
              <h1 className="pd-title">{project.name}</h1>
              {dataMode === 'demo' && hasPreviewData ? (
                <MenuSelect<'production' | 'preview'>
                  ariaLabel="Environment filter"
                  value={env}
                  onChange={(v) => go({ env: v, node: null })}
                  className="pd-env-menu"
                  dot={<span className={cx('env-dot', env === 'preview' ? 'env-dot-preview' : 'env-dot-prod')} aria-hidden="true" />}
                  options={[
                    { value: 'production', label: 'Production' },
                    { value: 'preview', label: 'Preview' },
                  ]}
                />
              ) : (
                <span className="pd-env-static">
                  <span className={cx('env-dot', env === 'preview' ? 'env-dot-preview' : 'env-dot-prod')} aria-hidden="true" />
                  {envLabel(env)}
                </span>
              )}
            </div>
            <p className="pd-sub">
              <span>{project.tagline}</span>
              <span className="pd-sub-sep" aria-hidden="true">·</span>
              <span>{project.stackLabel}</span>
            </p>
          </div>
        </div>
        <div className="pd-head-actions">
          <ReportMenu projectId={project.id} ariaLabel="Export project report" tip="Export project report (Markdown or CSV)" />
          {visitable && siteUrl ? (
            <a className="btn btn-primary" href={siteUrl} target="_blank" rel="noreferrer noopener">
              <span className="btn-icon">
                <ExternalLink size={17} aria-hidden="true" />
              </span>
              <span className="btn-label">Visit site</span>
            </a>
          ) : siteUrl ? (
            <Button
              variant="primary"
              icon={<Copy size={17} aria-hidden="true" />}
              onClick={() => copy(siteUrl, `Copied demo hostname ${siteUrl}`)}
              title="Demo hostname (.example) — not a live site. Copy it, or connect a live source for verified links."
            >
              Copy site URL
            </Button>
          ) : (
            <span className="pd-no-url">{dataMode === 'snapshot' ? 'No hostname in snapshot' : 'No verified hostname'}</span>
          )}
        </div>
      </div>

      {(dataMode === 'snapshot' || env === 'preview' || source.stale) && (
        <div className={cx('notice', env === 'preview' ? 'notice-info' : 'notice-warning')}>
          <span className="notice-icon">
            <TriangleAlert size={16} aria-hidden="true" />
          </span>
          <span>
            {dataMode === 'snapshot'
              ? 'Snapshot imports don’t include environments, deployments, bindings, hostnames or logs. Worker rows are grouped by name prefix; everything else shows an honest empty state.'
              : env === 'preview'
                ? `Preview view for ${project.name}. Only preview Workers, deployments and bindings are listed. Preview resources may be forgotten over time — check them in Resources before retiring anything.`
                : 'This snapshot is stale: its observation window ended more than 7 days ago.'}
          </span>
        </div>
      )}

      {/* -------------------------------- Tabs ------------------------------- */}
      <div className="pd-tabs" role="tablist" aria-label="Project sections">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`pd-tab-${t.key}`}
            aria-selected={tab === t.key}
            aria-controls={`pd-panel-${t.key}`}
            tabIndex={tab === t.key ? 0 : -1}
            className={cx('pd-tab', tab === t.key && 'is-active')}
            onClick={() => go({ tab: t.key, node: null })}
            onKeyDown={(e) => {
              const idx = TABS.findIndex((x) => x.key === tab);
              if (e.key === 'ArrowRight') {
                e.preventDefault();
                const next = TABS[(idx + 1) % TABS.length];
                go({ tab: next.key, node: null });
                window.setTimeout(() => document.getElementById(`pd-tab-${next.key}`)?.focus(), 0);
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                const next = TABS[(idx - 1 + TABS.length) % TABS.length];
                go({ tab: next.key, node: null });
                window.setTimeout(() => document.getElementById(`pd-tab-${next.key}`)?.focus(), 0);
              }
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ------------------------------- Summary ----------------------------- */}
      {tab === 'summary' && (
        <div className="pd-grid" id="pd-panel-summary" role="tabpanel" aria-labelledby="pd-tab-summary">
          <div className="pd-main">
            <TopologyCard
              topology={topologyEnv}
              project={project}
              env={env}
              isMobile={isMobile || isTablet}
              selectedNodeId={node}
              onSelect={(nodeId) => go({ node: nodeId ? (node === nodeId ? null : nodeId) : null })}
              inferred={inferredTopology}
              model={model}
            />
            <section className="card pd-dep-card" aria-labelledby="pd-recent-deploys">
              <div className="pd-card-head">
                <div>
                  <h2 id="pd-recent-deploys" className="section-title">
                    Recent deployments
                  </h2>
                  <p className="section-sub">Last 5 deployments to {envLabel(env)}</p>
                </div>
                {envDeployments.length > 5 && (
                  <button type="button" className="link-btn" onClick={() => go({ tab: 'deployments', node: null })}>
                    View all {envDeployments.length}
                  </button>
                )}
              </div>
              <DeployTable
                deployments={envDeployments.slice(0, 5)}
                dataMode={dataMode}
                emptyTitle="No deployments in this source"
                emptyBody={dataMode === 'snapshot' ? 'Deployments are not included in snapshot imports. The demo dataset includes fixture deployments.' : `No ${envLabel(env)} deployments were recorded for ${project.name}.`}
                onCopy={copy}
              />
            </section>
          </div>

          {/* ------------------------------ Inspector ------------------------ */}
          <aside className="card pd-inspector" aria-label="Inspector">
            {selectedNode ? (
              <NodeInspector
                node={selectedNode}
                resource={selectedResource}
                project={project}
                env={env}
                model={model}
                meta={meta}
                onClose={() => go({ node: null })}
              />
            ) : (
              <>
                <div className="insp-head">
                  <h2 className="section-title">Inspector</h2>
                  <p className="section-sub">
                    Runtime, health, and latest activity for {project.name}
                  </p>
                </div>
                <div className="insp-rows">
                  <InspRow icon={<CodeXml size={17} aria-hidden="true" />} label="Runtime" value={meta && primaryWorker?.runtime ? primaryWorker.runtime : dataMode === 'snapshot' ? 'Not in snapshot' : '—'} />
                  <InspRow icon={<Layers size={17} aria-hidden="true" />} label="Environment" value={dataMode === 'snapshot' ? 'Not in snapshot' : envLabel(env)} />
                  <InspRow
                    icon={<Link2 size={17} aria-hidden="true" />}
                    label="URL"
                    value={
                      siteUrl ? (
                        <span className="insp-url">
                          <span className="insp-url-text" title={siteUrl}>
                            {siteUrl}
                          </span>
                          <CopyButton text={siteUrl} label="Copy project URL" tip="Copy URL" size="sm" />
                        </span>
                      ) : (
                        <span className="muted">No verified hostname</span>
                      )
                    }
                  />
                </div>

                <div className="insp-section">
                  <div className="insp-section-head">
                    <h3 className="insp-section-title">Errors (last 24h)</h3>
                    <span className={cx('insp-section-meta', errorsLastDay === 0 && 'is-zero')}>{fmtInt(errorsLastDay)} total</span>
                  </div>
                  {dataMode === 'snapshot' && model.source.coverage.find((c) => c.id === 'workers')?.state === 'missing' ? (
                    <p className="insp-empty">Worker rows are not included in this snapshot.</p>
                  ) : errorsLastDay === 0 ? (
                    <p className="insp-zero">
                      <CircleCheck size={15} aria-hidden="true" />
                      No errors on {fmtDay(model.window.endDate)} (last 24h of the window).
                    </p>
                  ) : null}
                  {(errorsLastDay > 0 ? recentErrors : []).map((g, i) => (
                    <a key={i} href={incidentHref(g.incidentId)} className="insp-err-row">
                      <span className="insp-err-icon" aria-hidden="true">
                        <CircleX size={17} />
                      </span>
                      <span className="insp-err-text">
                        <span className="insp-err-msg">{g.message}</span>
                        <span className="insp-err-meta">
                          {fmtIstShort(g.lastSeenAt)} IST · {g.count} {pluralize(g.count, 'occurrence')}
                        </span>
                      </span>
                    </a>
                  ))}
                  {env === 'preview' && errorsLastDay === 0 && (
                    <p className="insp-empty">No preview-Worker errors were recorded on the final day of the window.</p>
                  )}
                  {earlierErrors.length > 0 && (
                    <>
                      <div className="insp-subhead">{errorsLastDay > 0 ? 'Earlier in this window' : 'Earlier in this window'}</div>
                      {earlierErrors.map((g, i) => (
                        <a key={'e' + i} href={incidentHref(g.incidentId)} className="insp-err-row">
                          <span className="insp-err-icon" aria-hidden="true">
                            <CircleX size={17} />
                          </span>
                          <span className="insp-err-text">
                            <span className="insp-err-msg">{g.message}</span>
                            <span className="insp-err-meta">
                              {fmtIstShort(g.lastSeenAt)} IST · {g.count} {pluralize(g.count, 'occurrence')}
                            </span>
                          </span>
                        </a>
                      ))}
                    </>
                  )}
                </div>

                <div className="insp-section">
                  <h3 className="insp-section-title">Latest deploy</h3>
                  {latestDeploy ? (
                    <>
                      <div className="insp-rows insp-rows-tight">
                        <InspRow
                          icon={<Rocket size={16} aria-hidden="true" />}
                          label="Version"
                          value={
                            <span className="version-chip">
                              {latestDeploy.version}
                              <CopyButton text={latestDeploy.version} label="Copy version" tip="Copy version" size="sm" />
                            </span>
                          }
                        />
                        <InspRow icon={<Clock size={16} aria-hidden="true" />} label="Deployed at" value={fmtIstDateTime(latestDeploy.deployedAt)} />
                        <InspRow icon={<User size={16} aria-hidden="true" />} label="Triggered by" value={latestDeploy.triggeredBy} />
                        <InspRow
                          icon={<GitBranch size={16} aria-hidden="true" />}
                          label="Source"
                          value={
                            <span className="insp-source">
                              <span className="mono">{latestDeploy.source}</span>
                              <CopyButton text={latestDeploy.source} label="Copy source reference" tip="Copy source" size="sm" />
                            </span>
                          }
                        />
                        <InspRow icon={<Server size={16} aria-hidden="true" />} label="Worker" value={latestDeploy.workerName} />
                      </div>
                      <div className={cx('insp-status-strip', latestDeploy.status === 'success' ? 'is-success' : 'is-failed')}>
                        <span className="insp-status-left">
                          {latestDeploy.status === 'success' ? <CircleCheck size={17} aria-hidden="true" /> : <CircleX size={17} aria-hidden="true" />}
                          {latestDeploy.status === 'success' ? 'Successful' : 'Failed'}
                        </span>
                        <span className="insp-status-dur">{fmtDuration(latestDeploy.durationSec)}</span>
                      </div>
                    </>
                  ) : (
                    <p className="insp-empty">
                      {dataMode === 'snapshot' ? 'Deployments are not included in snapshot imports.' : `No ${envLabel(env)} deployment recorded for ${project.name}.`}
                    </p>
                  )}
                </div>
              </>
            )}
          </aside>
        </div>
      )}

      {/* ----------------------------- Deployments --------------------------- */}
      {tab === 'deployments' && (
        <section className="card pd-dep-card" id="pd-panel-deployments" role="tabpanel" aria-labelledby="pd-tab-deployments">
          <div className="pd-card-head">
            <div>
              <h2 className="section-title">Deployments</h2>
              <p className="section-sub">
                {dataMode === 'snapshot'
                  ? 'Deployments are not part of snapshot imports.'
                  : `${envDeployments.length} ${envLabel(env)} ${pluralize(envDeployments.length, 'deployment')} for ${project.name}, newest first.`}
              </p>
            </div>
            {envDeployments.length > 0 && (
              <div className="field pd-dep-search">
                <span className="field-icon">
                  <CodeXml size={17} aria-hidden="true" />
                </span>
                <input
                  className="input"
                  type="text"
                  placeholder="Filter by version, message or Worker…"
                  aria-label="Filter deployments"
                  value={deployQuery}
                  onChange={(e) => setDeployQuery(e.target.value)}
                />
              </div>
            )}
          </div>
          <DeployTable
            deployments={filteredDeploys}
            dataMode={dataMode}
            emptyTitle={searchDeploys ? `No deployments match "${deployQuery.trim()}"` : 'No deployments in this source'}
            emptyBody={
              searchDeploys
                ? 'Clear the filter to see every deployment in this environment.'
                : dataMode === 'snapshot'
                  ? 'Deployments are not included in snapshot imports.'
                  : `No ${envLabel(env)} deployments were recorded for ${project.name}.`
            }
            onCopy={copy}
            emptyAction={searchDeploys ? <Button variant="secondary" onClick={() => setDeployQuery('')}>Clear filter</Button> : undefined}
          />
        </section>
      )}

      {/* ------------------------------- Bindings ---------------------------- */}
      {tab === 'bindings' && (
        <section className="card pd-dep-card" id="pd-panel-bindings" role="tabpanel" aria-labelledby="pd-tab-bindings">
          <div className="pd-card-head">
            <div>
              <h2 className="section-title">Bindings</h2>
              <p className="section-sub">
                {dataMode === 'snapshot'
                  ? 'Bindings are not part of snapshot imports.'
                  : `${envBindings.length} verified ${pluralize(envBindings.length, 'binding')} across ${project.name} (${envLabel(env)}).`}
              </p>
            </div>
          </div>
          {envBindings.length === 0 ? (
            <EmptyState
              icon={<Link2 size={22} aria-hidden="true" />}
              title={dataMode === 'snapshot' ? 'Bindings aren’t included in snapshot imports' : `No ${envLabel(env)} bindings`}
              action={dataMode === 'snapshot' ? <Button variant="secondary" onClick={() => navigate('#/connections')}>Data sources</Button> : undefined}
            >
              {dataMode === 'snapshot'
                ? 'A Pulse snapshot only carries aggregate Worker and KV rows. Deploy a live adapter to read bindings from Wrangler configuration or the Cloudflare API.'
                : `Switch to Production to inspect the ${project.name} bindings, or check Resources for unmapped dependencies.`}
            </EmptyState>
          ) : (
            <div className="table-wrap">
              <table className="data-table stack-table bindings-table">
                <thead>
                  <tr>
                    <th scope="col">Worker</th>
                    <th scope="col">Binding</th>
                    <th scope="col">Type</th>
                    <th scope="col">Target resource</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {envBindings.map((b) => (
                    <tr key={b.id}>
                      <td data-label="Worker">
                        <span className="mono binding-worker">{b.workerName}</span>
                      </td>
                      <td data-label="Binding">
                        <span className="version-chip binding-name">{b.bindingName}</span>
                      </td>
                      <td data-label="Type">
                        <Badge tone={b.type === 'kv' ? 'purple' : b.type === 'd1' ? 'info' : b.type === 'service' ? 'accent' : 'neutral'}>{bindingTypeLabel(b.type)}</Badge>
                      </td>
                      <td data-label="Target">
                        {b.targetId && model.resourceById[b.targetId] ? (
                          <a className="link-inline mono" href={resourceHref(b.targetId)}>
                            {b.targetName}
                          </a>
                        ) : (
                          <span className="mono">{b.targetName}</span>
                        )}
                      </td>
                      <td data-label="Status">
                        <span className="binding-verified">
                          <CircleCheck size={16} aria-hidden="true" />
                          Verified
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* --------------------------------- Logs ------------------------------ */}
      {tab === 'logs' && (
        <section className="pd-logs" id="pd-panel-logs" role="tabpanel" aria-labelledby="pd-tab-logs">
          {logEntries.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={<ScrollText size={22} aria-hidden="true" />}
                title={
                  dataMode === 'snapshot'
                    ? 'Logs aren’t included in snapshot imports'
                    : env === 'preview'
                      ? 'No preview log excerpts'
                      : 'No log excerpts for this project yet'
                }
                action={dataMode === 'snapshot' ? <Button variant="secondary" onClick={() => navigate('#/connections')}>View data sources</Button> : undefined}
              >
                {dataMode === 'snapshot'
                  ? 'Snapshot files only store aggregate rows and error entries. Live Worker logs require the server-side Cloudflare adapter described in Connections.'
                  : env === 'preview'
                    ? `No errors were captured for ${project.name} preview Workers in this window, so there are no log excerpts to show.`
                    : `No error log excerpts were captured for ${project.name} ${envLabel(env)} Workers in this window. That means zero recorded exceptions, not missing data.`}
              </EmptyState>
            </div>
          ) : (
            <>
              <div className="notice notice-accent">
                <span className="notice-icon">
                  <ScrollText size={16} aria-hidden="true" />
                </span>
                <span>
                  <strong>Redacted log excerpts.</strong> Every excerpt is passed through a sanitizer (tokens, keys, emails and signed query strings are removed) before display or copy. Live log tailing is not connected in this local build.
                </span>
              </div>
              {logEntries.map((inc) => (
                <article key={inc.id} className="card log-card">
                  <div className="log-card-head">
                    <div className="log-card-titles">
                      <h3 className="log-card-title">
                        {inc.title}
                        {inc.workerName && <span className="log-worker mono">{inc.workerName}</span>}
                      </h3>
                      <p className="log-card-sub">
                        {fmtIstDateTime(inc.lastSeenAt)} · {inc.log!.title} · {inc.stateLabel}
                      </p>
                    </div>
                    <CopyButton showLabel label="Copy sanitized" text={inc.log!.sanitizedText} toastMessage="Sanitized log copied to clipboard" />
                  </div>
                  <CodeBlock lines={inc.log!.lines} />
                  <div className="log-card-foot">
                    <a className="link-inline" href={incidentHref(inc.id)}>
                      Open incident details
                    </a>
                  </div>
                </article>
              ))}
            </>
          )}
        </section>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Small pieces                                                              */
/* -------------------------------------------------------------------------- */

function bindingTypeLabel(type: BindingDef['type']): string {
  switch (type) {
    case 'service':
      return 'Service binding';
    case 'kv':
      return 'KV namespace';
    case 'd1':
      return 'D1 database';
    case 'assets':
      return 'Assets';
    default:
      return 'Cron trigger';
  }
}

function InspRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="insp-row">
      <span className="insp-row-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="insp-row-label">{label}</span>
      <span className="insp-row-value">{value}</span>
    </div>
  );
}

function findNode(topology: TopologyDef | null, nodeId: string): TopologyNodeDef | null {
  if (!topology) return null;
  for (const col of topology.columns) {
    for (const n of col) if (n.id === nodeId) return n;
  }
  return null;
}

/* ------------------------------ Deploy table ------------------------------ */

function DeployTable({
  deployments,
  dataMode,
  emptyTitle,
  emptyBody,
  emptyAction,
  onCopy,
}: {
  deployments: DeploymentDef[];
  dataMode: string;
  emptyTitle: string;
  emptyBody: string;
  emptyAction?: React.ReactNode;
  onCopy: (text: string, toast: string) => void;
}) {
  if (deployments.length === 0) {
    return (
      <EmptyState icon={<Rocket size={22} aria-hidden="true" />} title={emptyTitle} action={emptyAction}>
        {emptyBody}
      </EmptyState>
    );
  }
  return (
    <div className="table-wrap">
      <table className="data-table deploy-table">
        <thead>
          <tr>
            <th scope="col">Version</th>
            <th scope="col">Message</th>
            <th scope="col">Deployed at (IST)</th>
            <th scope="col">Status</th>
            <th scope="col">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {deployments.map((d) => (
            <tr key={d.id}>
              <td className="cell-version" data-label="Version">
                <span className="version-chip">
                  {d.version}
                  <CopyButton text={d.version} label={`Copy version ${d.version}`} tip="Copy version" size="sm" />
                </span>
              </td>
              <td className="cell-message" data-label="Message">
                <span className="deploy-msg" title={d.message}>
                  {d.message}
                </span>
                <span className="deploy-worker mono">{d.workerName}</span>
              </td>
              <td className="cell-time" data-label="Deployed at">
                <span className="deploy-time">{fmtIstShort(d.deployedAt)} IST</span>
                <span className="deploy-time-sub">{fmtDuration(d.durationSec)} build</span>
              </td>
              <td className="cell-status" data-label="Status">
                {d.status === 'success' ? (
                  <span className="deploy-status is-success">
                    <CircleCheck size={17} aria-hidden="true" />
                    Successful
                  </span>
                ) : (
                  <span className="deploy-status is-failed">
                    <CircleX size={17} aria-hidden="true" />
                    Failed
                  </span>
                )}
              </td>
              <td className="cell-actions">
                <ActionMenu
                  ariaLabel={`Actions for deployment ${d.version}`}
                  tip="Deployment actions"
                  buttonClassName="row-menu-btn"
                  items={[
                    { label: 'Copy version', onSelect: () => onCopy(d.version, `Copied version ${d.version}`) },
                    { label: 'Copy commit message', onSelect: () => onCopy(d.message, 'Copied commit message') },
                    { label: 'Copy summary', onSelect: () => onCopy(`${d.version} · ${d.message} · ${fmtIstDateTime(d.deployedAt)}`, 'Copied deployment summary') },
                  ]}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {dataMode === 'snapshot' && <p className="sr-only">Deployments are fixture data.</p>}
    </div>
  );
}

/* ------------------------------ Topology card ----------------------------- */

function NodeTileIcon({ kind }: { kind: TopologyNodeDef['kind'] }) {
  switch (kind) {
    case 'visitors':
      return <Users size={18} aria-hidden="true" />;
    case 'worker':
      return <CodeXml size={18} aria-hidden="true" />;
    case 'kv':
      return <Layers size={18} aria-hidden="true" />;
    case 'd1':
      return <Database size={18} aria-hidden="true" />;
    case 'assets':
      return <Boxes size={18} aria-hidden="true" />;
    default:
      return <Clock size={18} aria-hidden="true" />;
  }
}

function nodeDisplay(node: TopologyNodeDef): { label: string; sub: string } {
  return { label: node.label, sub: node.sublabel };
}

function TopologyCard({
  topology,
  project,
  env,
  isMobile,
  selectedNodeId,
  onSelect,
  inferred,
  model,
}: {
  topology: TopologyDef | null;
  project: { id: string; name: string; color: string; icon: ProjectMeta['icon'] };
  env: 'production' | 'preview';
  isMobile: boolean;
  selectedNodeId: string | null;
  onSelect: (nodeId: string | null) => void;
  inferred: boolean;
  model: WorkspaceModel;
}) {
  const [viewMode, setViewMode] = useState<'graph' | 'list' | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const width = useElementWidth(bodyRef, 760);
  const autoList = isMobile || width < 600;
  const view = viewMode ?? (autoList ? 'list' : 'graph');

  const layout = useMemo(() => {
    if (!topology) return null;
    const cols = topology.columns.filter((c) => c.length > 0);
    const C = cols.length;
    const padX = 14;
    const padY = 26;
    const nodeH = 66;
    const rowGap = 20;
    const minColGap = 22;
    const usable = Math.max(240, width - padX * 2);
    const nodeW = C <= 1 ? Math.min(190, usable) : Math.max(122, Math.min(178, (usable - (C - 1) * minColGap) / C));
    const colGap = C > 1 ? Math.max(minColGap, (usable - C * nodeW) / (C - 1)) : 0;
    const maxRows = Math.max(...cols.map((c) => c.length), 1);
    const contentH = maxRows * nodeH + (maxRows - 1) * rowGap;
    const height = contentH + padY * 2;
    const pos: Record<string, { x: number; y: number }> = {};
    cols.forEach((col, ci) => {
      const colH = col.length * nodeH + (col.length - 1) * rowGap;
      const startY = padY + (contentH - colH) / 2;
      const x = C <= 1 ? (width - nodeW) / 2 : padX + ci * (nodeW + colGap);
      col.forEach((n, ri) => {
        pos[n.id] = { x, y: startY + ri * (nodeH + rowGap) };
      });
    });
    return { cols, nodeW, nodeH, height, pos };
  }, [topology, width]);

  const title = 'Service topology';
  const sub = topology
    ? `${inferred ? 'Inferred request flow' : 'Live architecture and request flow'} for ${project.name} (${envLabel(env)})`
    : `Request flow for ${project.name} (${envLabel(env)})`;

  return (
    <section className="card pd-topo-card" aria-labelledby="pd-topo-title">
      <div className="pd-card-head pd-topo-head">
        <div>
          <h2 id="pd-topo-title" className="section-title">
            {title}
          </h2>
          <p className="section-sub">{sub}</p>
        </div>
        {topology && (
          <Segmented<'graph' | 'list'>
            ariaLabel="Topology view"
            className="topo-toggle"
            value={view}
            onChange={(v) => setViewMode(v)}
            options={[
              { value: 'graph', label: 'Graph', icon: <Network size={15} aria-hidden="true" /> },
              { value: 'list', label: 'List', icon: <List size={15} aria-hidden="true" /> },
            ]}
          />
        )}
      </div>

      <div className="topo-body" ref={bodyRef}>
        {!topology || !layout ? (
          <EmptyState icon={<Network size={22} aria-hidden="true" />} title={`No ${envLabel(env)} request path to draw`}>
            {env === 'preview'
              ? `No preview Workers were found for ${project.name}. Switch to Production to see the live topology, or check Resources for preview KV and D1 data.`
              : 'This project has no Worker rows in the current dataset.'}
          </EmptyState>
        ) : (
          <>
            {inferred && (
              <p className="topo-inferred-note">
                <TriangleAlert size={14} aria-hidden="true" />
                {model.meta ? 'Preview nodes are derived from resource metadata; only HTTPS entry edges are inferred.' : 'Inferred from snapshot names — dependency bindings aren’t included in snapshot imports.'}
              </p>
            )}
            {view === 'graph' ? (
              <div className="topo-canvas" style={{ height: layout.height }} aria-hidden={false}>
                <svg className="topo-edges" width="100%" height={layout.height} viewBox={`0 0 ${width} ${layout.height}`} aria-hidden="true">
                  <defs>
                    <marker id="topo-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                      <path d="M 0 1 L 9 5 L 0 9 z" style={{ fill: 'var(--chart-line)' }} />
                    </marker>
                  </defs>
                  {topology.edges.map((e) => {
                    const a = layout.pos[e.from];
                    const b = layout.pos[e.to];
                    if (!a || !b) return null;
                    const x1 = a.x + layout.nodeW;
                    const y1 = a.y + layout.nodeH / 2;
                    const x2 = b.x - 2;
                    const y2 = b.y + layout.nodeH / 2;
                    const dx = Math.max(18, Math.abs(x2 - x1) * 0.45);
                    const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
                    const activeEdge = selectedNodeId === e.from || selectedNodeId === e.to;
                    return <path key={e.id} d={d} className={cx('topo-edge', activeEdge && 'is-active')} markerEnd="url(#topo-arrow)" fill="none" />;
                  })}
                </svg>
                {layout.cols.flatMap((col) =>
                  col.map((n) => {
                    const p = layout.pos[n.id];
                    if (!p) return null;
                    const selected = selectedNodeId === n.id;
                    const disp = nodeDisplay(n);
                    return (
                      <button
                        key={n.id}
                        type="button"
                        className={cx('topo-node', `topo-kind-${n.kind}`, selected && 'is-selected')}
                        style={{ left: p.x, top: p.y, width: layout.nodeW, height: layout.nodeH }}
                        aria-pressed={selected}
                        aria-label={`${disp.label}, ${disp.sub}. Select to inspect`}
                        onClick={() => onSelect(n.id)}
                      >
                        <span className="topo-node-icon">
                          <NodeTileIcon kind={n.kind} />
                        </span>
                        <span className="topo-node-text">
                          <span className="topo-node-label">{disp.label}</span>
                          <span className="topo-node-sub">{disp.sub}</span>
                        </span>
                        {n.kind !== 'visitors' && <span className="topo-node-dot" aria-hidden="true" />}
                      </button>
                    );
                  }),
                )}
              </div>
            ) : (
              <ul className="topo-list" aria-label="Topology list alternative">
                {layout.cols.flatMap((col) =>
                  col.map((n) => {
                    const incoming = topology.edges.filter((e) => e.to === n.id);
                    const outgoing = topology.edges.filter((e) => e.from === n.id);
                    const selected = selectedNodeId === n.id;
                    const fromLabel = (id: string) => {
                      for (const c of topology.columns) for (const x of c) if (x.id === id) return x.label;
                      return id;
                    };
                    return (
                      <li key={n.id}>
                        <button type="button" className={cx('topo-list-item', selected && 'is-selected')} aria-pressed={selected} onClick={() => onSelect(n.id)}>
                          <span className={`topo-list-icon topo-kind-${n.kind}`}>
                            <NodeTileIcon kind={n.kind} />
                          </span>
                          <span className="topo-list-text">
                            <span className="topo-list-label">
                              {n.label}
                              <span className="topo-list-sub">{n.sublabel}</span>
                            </span>
                            {incoming.length > 0 && (
                              <span className="topo-list-edges">
                                From {incoming.map((e) => `${fromLabel(e.from)} (${e.label})`).join(', ')}
                              </span>
                            )}
                            {outgoing.length > 0 && (
                              <span className="topo-list-edges">
                                To {outgoing.map((e) => `${fromLabel(e.to)} (${e.label})`).join(', ')}
                              </span>
                            )}
                          </span>
                          <ChevronRight size={16} aria-hidden="true" className="topo-list-chev" />
                        </button>
                      </li>
                    );
                  }),
                )}
              </ul>
            )}
          </>
        )}
      </div>
    </section>
  );
}

/* --------------------------- Node inspector (selected) -------------------- */

function NodeInspector({
  node,
  resource,
  project,
  env,
  model,
  meta,
  onClose,
}: {
  node: TopologyNodeDef;
  resource: ResourceRow | null;
  project: { id: string; name: string };
  env: 'production' | 'preview';
  model: WorkspaceModel;
  meta: WorkspaceMeta | null;
  onClose: () => void;
}) {
  const kindLabel =
    node.kind === 'visitors'
      ? 'Traffic source'
      : node.kind === 'worker'
        ? 'Worker'
        : node.kind === 'kv'
          ? 'KV namespace'
          : node.kind === 'd1'
            ? 'D1 database'
            : node.kind === 'assets'
              ? 'Cloudflare Assets'
              : 'Cron trigger';

  const workerBindings = resource && resource.type === 'worker' ? model.bindings.filter((b) => b.workerName === resource.name) : [];
  const dependents = resource
    ? model.bindings.filter((b) => b.targetId === resource.id)
    : [];
  const assetsBindings = node.kind === 'assets' ? model.bindings.filter((b) => b.targetId === `assets:${project.id}` && b.env === env) : [];

  const description =
    resource?.description ??
    (node.kind === 'visitors'
      ? 'Clients reaching the Worker over HTTPS. Select any node to inspect its verified dependencies.'
      : node.kind === 'assets'
        ? 'Static files served through the Worker assets binding.'
        : 'No further metadata is available for this node.');

  return (
    <div className="node-inspector">
      <div className="insp-head insp-head-row">
        <div className="node-insp-title">
          <span className={`node-insp-icon topo-kind-${node.kind}`}>
            <NodeTileIcon kind={node.kind} />
          </span>
          <div>
            <h2 className="section-title node-insp-name">{node.label}</h2>
            <p className="section-sub">{kindLabel}{resource?.env === 'preview' || node.env === 'preview' ? ' · Preview' : node.env === 'production' || resource?.env === 'production' ? ' · Production' : ''}</p>
          </div>
        </div>
        <button type="button" className="icon-btn has-tip" data-tip="Back to project inspector" data-place="left" aria-label="Close node inspector" onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <p className="node-insp-desc">{description}</p>

      <div className="insp-rows insp-rows-tight">
        {resource ? (
          <>
            <InspRow icon={<Layers size={16} aria-hidden="true" />} label="Environment" value={envLabel(resource.env)} />
            <InspRow
              icon={<Boxes size={16} aria-hidden="true" />}
              label={resource.type === 'worker' ? 'Requests in range' : 'Activity in range'}
              value={
                resource.activity.total == null
                  ? 'Not tracked'
                  : resource.type === 'worker'
                    ? `${fmtInt(resource.activity.total)} requests`
                    : `${fmtInt(resource.activity.total)} ops`
              }
            />
            {resource.sizeBytes != null && <InspRow icon={<Database size={16} aria-hidden="true" />} label="Storage size" value={`${Math.round(resource.sizeBytes / 1024 / 1024)} MB`} />}
            {resource.lastActiveDate && <InspRow icon={<Clock size={16} aria-hidden="true" />} label="Last activity" value={`${fmtIstWeekdayLong(resource.lastActiveDate + 'T12:00:00.000Z')}, ${fmtDay(resource.lastActiveDate)} (UTC)`} />}
            {resource.hostnames.length > 0 && <InspRow icon={<Link2 size={16} aria-hidden="true" />} label="Hostname" value={<span className="mono node-host">{resource.hostnames[0]}</span>} />}
          </>
        ) : (
          <InspRow icon={<Layers size={16} aria-hidden="true" />} label="Layer" value={kindLabel} />
        )}
      </div>

      {resource?.type === 'worker' && (
        <div className="insp-section">
          <div className="insp-section-head">
            <h3 className="insp-section-title">Verified bindings</h3>
            <span className="insp-section-meta">
              {workerBindings.filter((b) => b.verified).length} of {workerBindings.length} met
            </span>
          </div>
          {workerBindings.length === 0 ? (
            <p className="insp-empty">No bindings were found for this Worker in the current source.</p>
          ) : (
            <ul className="dep-list">
              {workerBindings.map((b) => (
                <li key={b.id} className="dep-item">
                  <CircleCheck size={16} aria-hidden="true" className="dep-ok" />
                  <span className="dep-name mono">{b.bindingName}</span>
                  <span className="dep-arrow" aria-hidden="true">
                    →
                  </span>
                  <span className="dep-target">
                    {b.targetName}
                    <span className="dep-kind"> ({bindingTypeLabel(b.type)})</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {resource && (resource.type === 'kv' || resource.type === 'd1') && (
        <div className="insp-section">
          <div className="insp-section-head">
            <h3 className="insp-section-title">Bound Workers</h3>
            <span className="insp-section-meta">
              {dependents.filter((b) => b.verified).length} of {dependents.length} met
            </span>
          </div>
          {dependents.length === 0 ? (
            <>
              <p className="insp-empty">
                {resource.type === 'kv'
                  ? 'No matching Worker rows reference this path. Select a Worker node to inspect its bindings.'
                  : 'Select a Worker node to inspect its bindings.'}
              </p>
              {resource.activity.state === 'verified-zero' && (
                <div className="notice notice-warning retire-note">
                  <span className="notice-icon">
                    <TriangleAlert size={16} aria-hidden="true" />
                  </span>
                  <span>
                    <strong>Zero returned activity does not prove this resource is safe to retire.</strong> Verify bindings, hostnames and recent deployments in the Cloudflare dashboard before deleting anything.
                  </span>
                </div>
              )}
            </>
          ) : (
            <ul className="dep-list">
              {dependents.map((b) => (
                <li key={b.id} className="dep-item">
                  <CircleCheck size={16} aria-hidden="true" className="dep-ok" />
                  <span className="dep-target">
                    <span className="mono">{b.workerName}</span>
                    <span className="dep-kind"> · binding {b.bindingName}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {node.kind === 'assets' && (
        <div className="insp-section">
          <div className="insp-section-head">
            <h3 className="insp-section-title">Assets bindings</h3>
            <span className="insp-section-meta">{assetsBindings.filter((b) => b.verified).length} of {assetsBindings.length} met</span>
          </div>
          {assetsBindings.length === 0 ? (
            <p className="insp-empty">No Worker bindings to static assets were found in this environment.</p>
          ) : (
            <ul className="dep-list">
              {assetsBindings.map((b) => (
                <li key={b.id} className="dep-item">
                  <CircleCheck size={16} aria-hidden="true" className="dep-ok" />
                  <span className="dep-target">
                    <span className="mono">{b.workerName}</span>
                    <span className="dep-kind"> · binding {b.bindingName}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {node.kind === 'visitors' && (
        <div className="insp-section">
          <h3 className="insp-section-title">Entry points</h3>
          <p className="insp-empty">Traffic enters through the public Workers shown in the topology. Select a Worker to see its bindings.</p>
        </div>
      )}

      <div className="node-insp-actions">
        {resource && (
          <Button variant="primary" icon={<ExternalLink size={16} aria-hidden="true" />} onClick={() => navigate(resourceHref(resource.id))}>
            Open in Resources
          </Button>
        )}
        <Button variant="secondary" onClick={onClose}>
          Close inspector
        </Button>
      </div>
      {meta == null && (
        <p className="insp-empty">Imported snapshot: node links are inferred from Worker names, not verified bindings.</p>
      )}
    </div>
  );
}
