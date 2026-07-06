import { ImportExportWorkspace } from '@/modules/import-export/components/import-export-workspace';

export const metadata = {
  title: 'Import & Export',
  description:
    'Import Excel and CSV financial data with guided column mapping, Zod validation, and atomic undo, or export styled multi-sheet workbooks and JSON backups.',
};

export default function ImportExportPage() {
  return <ImportExportWorkspace />;
}
