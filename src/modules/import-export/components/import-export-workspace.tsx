'use client';

import { DatabaseBackup, Download, FileSpreadsheet, History, Upload } from 'lucide-react';
import { useState } from 'react';
import { ErrorBoundary } from '@/components/common/error-boundary';
import { PageHeader } from '@/components/common/page-header';
import { Button } from '@/components/ui/button';
import { Tabs, type TabItem } from '@/components/ui/tabs';
import { GoogleSheetsConnectionCard } from '@/modules/google-sheets/components/google-sheets-connection-card';
import { useExportDataMutation } from '../hooks';
import { ExportStudio } from './export-studio';
import { ImportHistoryPanel } from './import-history-panel';
import { ImportWizard } from './import-wizard';
import { JsonBackupPanel } from './json-backup-panel';

type WorkspaceTab = 'import' | 'export' | 'sheets' | 'backup' | 'history';

const TABS: readonly TabItem[] = [
  {
    id: 'import',
    label: 'Import Wizard',
    icon: <Upload className="h-3.5 w-3.5" aria-hidden="true" />,
  },
  {
    id: 'export',
    label: 'Export & Templates',
    icon: <Download className="h-3.5 w-3.5" aria-hidden="true" />,
  },
  {
    id: 'sheets',
    label: 'Google Sheets',
    icon: <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />,
  },
  {
    id: 'backup',
    label: 'JSON Backup & Restore',
    icon: <DatabaseBackup className="h-3.5 w-3.5" aria-hidden="true" />,
  },
  {
    id: 'history',
    label: 'Import History',
    icon: <History className="h-3.5 w-3.5" aria-hidden="true" />,
  },
];

export function ImportExportWorkspace() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('import');
  const exportMutation = useExportDataMutation();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Import & Export"
        description="Bulk-import Excel, CSV, or JSON (single or all modules) with AI data review & auto-fix, column mapping, and atomic undo. Sync directly to Google Sheets or export styled workbooks and JSON."
        actions={
          <Button
            variant="secondary"
            size="sm"
            loading={exportMutation.isPending}
            onClick={() => exportMutation.mutate({ type: 'all', format: 'xlsx' })}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Full Excel Backup
          </Button>
        }
      />

      <Tabs items={TABS} activeId={activeTab} onChange={(id) => setActiveTab(id as WorkspaceTab)} />

      <ErrorBoundary>
        {activeTab === 'import' ? (
          <ImportWizard
            onImportComplete={() => undefined}
            onOpenBackupTab={() => setActiveTab('backup')}
          />
        ) : null}
        {activeTab === 'export' ? <ExportStudio /> : null}
        {activeTab === 'sheets' ? <GoogleSheetsConnectionCard /> : null}
        {activeTab === 'backup' ? <JsonBackupPanel /> : null}
        {activeTab === 'history' ? (
          <ImportHistoryPanel onStartImport={() => setActiveTab('import')} />
        ) : null}
      </ErrorBoundary>
    </div>
  );
}
