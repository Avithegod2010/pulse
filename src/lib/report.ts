import type { MeterView, ProjectView, ResourceRow, WorkspaceModel } from './derive';
import { envLabel, type IncidentView } from './derive';
import type { DeploymentDef } from './types';
import { fmtCompact, fmtGB, fmtInt, fmtIstDateTime, fmtPercent, fmtRangeLabel, slugify } from './format';

export interface ReportOptions {
  /** When set, produce a report scoped to that project instead of the whole workspace. */
  projectId?: string | null;
  generatedAt?: Date;
  /** Optional display name for the active snapshot (defaults to the source label). */
  sourceName?: string | null;
}

function mdCell(v: string): string {
  return v.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

function mdTable(headers: string[], rows: string[][]): string {
  const head = '| ' + headers.map(mdCell).join(' | ') + ' |';
  const sep = '| ' + headers.map(() => '---').join(' | ') + ' |';
  const body = rows.map((r) => '| ' + r.map(mdCell).join(' | ') + ' |');
  return [head, sep, ...body].join('\n');
}

function csvCell(v: string | number | null | undefined): string {
  const s = v == null ? '' : String(v);
  if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

export function formatMeterValue(meter: MeterView, value: number | null | undefined): string {
  if (value == null) return '—';
  if (meter.unit === 'GB') return fmtGB(value);
  return fmtCompact(value);
}

function meterStatus(m: MeterView): string {
  if (m.percent != null) return m.stateLabel + ' (' + fmtPercent(m.percent) + ')';
  return m.stateLabel;
}

function resourceActivity(r: ResourceRow): string {
  if (r.activity.state === 'missing') return 'Not tracked';
  if (r.activity.state === 'verified-zero') return '0';
  return fmtCompact(r.activity.total ?? 0);
}

function projectDeployments(model: WorkspaceModel, project: ProjectView): DeploymentDef[] {
  const envs = new Set([...project.workers, ...project.kv, ...project.d1].map((r) => r.env));
  void envs;
  return model.deployments.filter((d) => d.projectId === project.id);
}

function projectIncidents(model: WorkspaceModel, project: ProjectView): IncidentView[] {
  return model.incidents.filter((i) => i.projectId === project.id || (i.projectId === null && project.workers.some((w) => w.name === i.workerName)));
}

function sourceLine(model: WorkspaceModel, opts: ReportOptions, generatedAt: Date): string {
  const source = opts.sourceName ?? model.source.label;
  return 'Generated ' + fmtIstDateTime(generatedAt.toISOString()) + ' · Source: ' + source + ' · Range: ' + fmtRangeLabel(model.range.startDate, model.range.endDate) + ' (' + model.range.days.length + ' UTC days)';
}

/* --------------------------------- Markdown -------------------------------- */

export function reportMarkdown(model: WorkspaceModel, opts: ReportOptions = {}): string {
  const generatedAt = opts.generatedAt ?? new Date();
  const project = opts.projectId ? model.projects.find((p) => p.id === opts.projectId) ?? null : null;
  const lines: string[] = [];

  if (project) {
    lines.push('# Pulse project report — ' + project.name);
    lines.push('');
    lines.push(sourceLine(model, opts, generatedAt));
    lines.push('');
    lines.push('## Status');
    lines.push('');
    lines.push('- **Health:** ' + project.healthLabel + ' — ' + project.healthReason);
    lines.push('- **Open incidents:** ' + project.openIncidents);
    lines.push('- **Workers:** ' + project.workersCount + ' (' + project.activeWorkers + ' active on the final day of the range)');
    lines.push('- **Requests (range):** ' + fmtInt(project.requests));
    lines.push('- **Errors (range):** ' + fmtInt(project.errors) + ' · error rate ' + fmtPercent(project.errorRatePct));
    if (project.lastDeploy) lines.push('- **Latest deploy:** ' + project.lastDeploy.workerName + ' · ' + project.lastDeploy.version + ' · ' + project.lastDeploy.status + ' · ' + fmtIstDateTime(project.lastDeploy.deployedAt));
    lines.push('- **Stack:** ' + project.stackLabel);
    lines.push('');
    if (project.description) {
      lines.push('> ' + project.description);
      lines.push('');
    }

    const resources = [...project.workers, ...project.kv, ...project.d1];
    lines.push('## Resources (' + resources.length + ')');
    lines.push('');
    if (resources.length === 0) {
      lines.push('No resources are linked to this project in the current dataset.');
    } else {
      lines.push(
        mdTable(
          ['Resource', 'Type', 'Environment', 'Activity in range', 'Errors in range'],
          resources.map((r) => [
            r.name,
            r.type === 'worker' ? 'Worker' : r.type === 'kv' ? 'KV namespace' : 'D1 database',
            r.env === 'unknown' ? 'Unknown' : envLabel(r.env),
            resourceActivity(r),
            r.errorsInRange == null ? '—' : fmtInt(r.errorsInRange),
          ]),
        ),
      );
    }
    lines.push('');

    const deps = projectDeployments(model, project).slice().sort((a, b) => Date.parse(b.deployedAt) - Date.parse(a.deployedAt)).slice(0, 10);
    lines.push('## Recent deployments');
    lines.push('');
    if (deps.length === 0) {
      lines.push('No deployments are included in the current data source.');
    } else {
      lines.push(
        mdTable(
          ['Deployed', 'Worker', 'Environment', 'Version', 'Status', 'Message'],
          deps.map((d) => [fmtIstDateTime(d.deployedAt), d.workerName, d.env === 'production' ? 'Production' : 'Preview', d.version, d.status, d.message ?? '']),
        ),
      );
    }
    lines.push('');

    const incs = projectIncidents(model, project);
    lines.push('## Incidents (' + incs.length + ')');
    lines.push('');
    if (incs.length === 0) {
      lines.push('No incidents are recorded for this project in the current dataset.');
    } else {
      lines.push(
        mdTable(
          ['Incident', 'Status', 'Severity', 'Started', 'Summary'],
          incs.map((i) => [i.title, i.status === 'open' ? 'Open' : 'Resolved', i.severity, fmtIstDateTime(i.startedAt), i.summary]),
        ),
      );
    }
    lines.push('');
    lines.push('---');
    lines.push('');
    lines.push('_Account-level Cloudflare usage meters are not split by project; export the workspace report for meters and limits._');
    lines.push('');
    return lines.join('\n');
  }

  lines.push('# Pulse workspace report');
  lines.push('');
  lines.push(sourceLine(model, opts, generatedAt));
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  lines.push(
    mdTable(
      ['Metric', 'Value'],
      [
        ['Requests', fmtInt(model.totals.requests)],
        ['Errors', fmtInt(model.totals.errors)],
        ['Error rate', fmtPercent(model.totals.errorRatePct)],
        ['Workers', fmtInt(model.totals.workersCount)],
        ['Active Workers (final day)', fmtInt(model.totals.activeWorkers)],
        ['KV operations', fmtInt(model.totals.kvOps)],
        ['Projects', fmtInt(model.projects.filter((p) => !p.unmapped).length)],
      ],
    ),
  );
  lines.push('');

  lines.push('## Needs attention (' + model.alerts.length + ')');
  lines.push('');
  if (model.alerts.length === 0) {
    lines.push('Nothing needs attention in this dataset.');
  } else {
    for (const a of model.alerts) lines.push('- **' + a.title + '** (' + a.severity + ') — ' + a.subtitle);
  }
  lines.push('');

  lines.push('## Projects');
  lines.push('');
  lines.push(
    mdTable(
      ['Project', 'Health', 'Workers', 'Requests', 'Errors', 'Error rate', 'Last deploy'],
      model.projects.map((p) => [
        p.name,
        p.healthLabel,
        fmtInt(p.workersCount),
        fmtInt(p.requests),
        fmtInt(p.errors),
        fmtPercent(p.errorRatePct),
        p.lastDeploy ? fmtIstDateTime(p.lastDeploy.deployedAt) : '—',
      ]),
    ),
  );
  lines.push('');

  lines.push('## Usage & limits (latest cycle)');
  lines.push('');
  lines.push(
    mdTable(
      ['Meter', 'Used', 'Limit', 'Status', 'Period', 'Reset', 'Source'],
      model.latestMeters.map((m) => [
        m.product,
        m.used == null ? '—' : formatMeterValue(m, m.used) + ' ' + m.unit,
        m.limit == null ? 'Not provided' : formatMeterValue(m, m.limit) + ' ' + m.unit,
        meterStatus(m),
        m.periodLabel,
        m.resetLabel,
        m.source,
      ]),
    ),
  );
  lines.push('');

  const openIncidents = model.incidents.filter((i) => i.status === 'open');
  lines.push('## Open incidents (' + openIncidents.length + ')');
  lines.push('');
  if (openIncidents.length === 0) {
    lines.push('No open incidents in this dataset.');
  } else {
    lines.push(
      mdTable(
        ['Incident', 'Project', 'Severity', 'Started', 'Summary'],
        openIncidents.map((i) => [i.title, i.projectName, i.severity, fmtIstDateTime(i.startedAt), i.summary]),
      ),
    );
  }
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push('_Generated locally by Pulse. No data left this device during export._');
  lines.push('');
  return lines.join('\n');
}

/* ----------------------------------- CSV ----------------------------------- */

export function reportCsv(model: WorkspaceModel, opts: ReportOptions = {}): string {
  const generatedAt = opts.generatedAt ?? new Date();
  const project = opts.projectId ? model.projects.find((p) => p.id === opts.projectId) ?? null : null;
  const rows: (string | number | null)[][] = [['section', 'item', 'metric', 'value', 'unit', 'status']];

  if (project) {
    rows.push(['project', project.name, 'health', project.healthLabel, '', project.healthReason]);
    rows.push(['project', project.name, 'open_incidents', project.openIncidents, 'incidents', '']);
    rows.push(['project', project.name, 'workers', project.workersCount, 'workers', '']);
    rows.push(['project', project.name, 'active_workers', project.activeWorkers, 'workers', '']);
    rows.push(['project', project.name, 'requests', project.requests, 'requests', '']);
    rows.push(['project', project.name, 'errors', project.errors, 'errors', '']);
    rows.push(['project', project.name, 'error_rate_pct', Math.round(project.errorRatePct * 100) / 100, '%', '']);
    rows.push(['project', project.name, 'stack', project.stackLabel, '', '']);
    if (project.lastDeploy) rows.push(['project', project.name, 'latest_deploy', project.lastDeploy.version, project.lastDeploy.workerName, project.lastDeploy.status]);

    for (const r of [...project.workers, ...project.kv, ...project.d1]) {
      rows.push(['resource', r.name, 'type', r.type === 'worker' ? 'Worker' : r.type === 'kv' ? 'KV namespace' : 'D1 database', '', '']);
      rows.push(['resource', r.name, 'environment', r.env === 'unknown' ? 'Unknown' : envLabel(r.env), '', '']);
      rows.push(['resource', r.name, 'activity_in_range', resourceActivity(r), '', r.activity.state]);
      rows.push(['resource', r.name, 'errors_in_range', r.errorsInRange == null ? '' : r.errorsInRange, 'errors', '']);
    }
    for (const d of projectDeployments(model, project)) {
      rows.push(['deployment', d.workerName, 'deployed_at', d.deployedAt, 'ISO UTC', d.status]);
      rows.push(['deployment', d.workerName + ' @ ' + d.version, 'environment', d.env === 'production' ? 'Production' : 'Preview', '', '']);
    }
    for (const i of projectIncidents(model, project)) {
      rows.push(['incident', i.title, 'status', i.status, i.severity, i.summary]);
      rows.push(['incident', i.title, 'started_at', i.startedAt, 'ISO UTC', '']);
    }
  } else {
    const label = opts.sourceName ?? model.source.label;
    rows.push(['workspace', label, 'range', fmtRangeLabel(model.range.startDate, model.range.endDate), 'UTC days=' + model.range.days.length, '']);
    rows.push(['workspace', label, 'requests', model.totals.requests, 'requests', '']);
    rows.push(['workspace', label, 'errors', model.totals.errors, 'errors', '']);
    rows.push(['workspace', label, 'error_rate_pct', Math.round(model.totals.errorRatePct * 1000) / 1000, '%', '']);
    rows.push(['workspace', label, 'workers', model.totals.workersCount, 'workers', '']);
    rows.push(['workspace', label, 'active_workers', model.totals.activeWorkers, 'workers', '']);
    rows.push(['workspace', label, 'kv_operations', model.totals.kvOps, 'operations', '']);
    for (const a of model.alerts) rows.push(['attention', a.title, a.kind, a.subtitle, '', a.severity]);
    for (const p of model.projects) {
      rows.push(['project', p.name, 'health', p.healthLabel, p.healthReason, '']);
      rows.push(['project', p.name, 'workers', p.workersCount, 'workers', '']);
      rows.push(['project', p.name, 'requests', p.requests, 'requests', '']);
      rows.push(['project', p.name, 'errors', p.errors, 'errors', '']);
      rows.push(['project', p.name, 'error_rate_pct', Math.round(p.errorRatePct * 100) / 100, '%', '']);
      if (p.lastDeploy) rows.push(['project', p.name, 'latest_deploy', fmtIstDateTime(p.lastDeploy.deployedAt), p.lastDeploy.workerName, p.lastDeploy.status]);
    }
    for (const m of model.latestMeters) {
      rows.push(['meter', m.product, 'used', m.used == null ? '' : m.used, m.unit, m.stateLabel + (m.percent != null ? ' (' + fmtPercent(m.percent) + ')' : '')]);
      rows.push(['meter', m.product, 'limit', m.limit == null ? '' : m.limit, m.unit, '']);
      rows.push(['meter', m.product, 'percent', m.percent == null ? '' : Math.round(m.percent * 100) / 100, '%', '']);
      rows.push(['meter', m.product, 'reset', m.resetLabel, m.periodLabel, '']);
      rows.push(['meter', m.product, 'source', m.source, '', '']);
    }
    for (const i of model.incidents) {
      rows.push(['incident', i.title, 'status', i.status, i.severity, i.projectName]);
      rows.push(['incident', i.title, 'started_at', i.startedAt, 'ISO UTC', '']);
      rows.push(['incident', i.title, 'summary', i.summary, '', '']);
    }
  }

  void generatedAt;
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function reportFilename(model: WorkspaceModel, opts: ReportOptions, ext: 'md' | 'csv'): string {
  if (opts.projectId) {
    const project = model.projects.find((p) => p.id === opts.projectId);
    return 'pulse-' + slugify(project?.name ?? opts.projectId) + '-report-' + model.range.endDate + '.' + ext;
  }
  return 'pulse-workspace-report-' + model.range.endDate + '.' + ext;
}
