import { useApp } from '../state/AppContext';
import { ActionMenu } from './ui/Menu';
import { downloadTextFile } from '../hooks/download';
import { reportCsv, reportFilename, reportMarkdown } from '../lib/report';

/**
 * One-tap report exports: Markdown status summary and CSV rows. When projectId
 * is set the report is scoped to that project; otherwise it covers the whole
 * workspace for the selected date range.
 */
export function ReportMenu({
  projectId = null,
  buttonClassName = 'icon-btn',
  ariaLabel = 'Export report',
  tip = 'Export report (Markdown or CSV)',
  align = 'right',
}: {
  projectId?: string | null;
  buttonClassName?: string;
  ariaLabel?: string;
  tip?: string;
  align?: 'left' | 'right';
}) {
  const { model, source, snapshots, activeSnapshotId, pushToast } = useApp();
  const activeName = activeSnapshotId ? snapshots.find((s) => s.id === activeSnapshotId)?.name ?? null : null;
  const sourceName = activeName ?? source.label;

  const download = (kind: 'md' | 'csv') => {
    const opts = { projectId, generatedAt: new Date(), sourceName };
    const text = kind === 'md' ? reportMarkdown(model, opts) : reportCsv(model, opts);
    const name = reportFilename(model, opts, kind);
    downloadTextFile(name, text, kind === 'md' ? 'text/markdown;charset=utf-8' : 'text/csv;charset=utf-8');
    pushToast(`Exported ${name}`, 'success');
  };

  return (
    <ActionMenu
      ariaLabel={ariaLabel}
      tip={tip}
      align={align}
      buttonClassName={buttonClassName}
      items={[
        { label: 'Markdown report (.md)', onSelect: () => download('md') },
        { label: 'CSV data (.csv)', onSelect: () => download('csv') },
      ]}
    />
  );
}
