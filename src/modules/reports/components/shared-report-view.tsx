'use client';

import { Lock, Printer } from 'lucide-react';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { useSharedReportViewQuery } from '../hooks';
import { ReportViewer } from './report-viewer';

export function SharedReportView({ token }: { token: string }) {
  const chartRef = useRef<HTMLDivElement | null>(null);
  const query = useSharedReportViewQuery(token);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-line print:hidden">
        <div className="flex items-center gap-2 text-xs text-fg-muted">
          <Lock className="h-3.5 w-3.5 text-accent" />
          <span>Read-Only Signed Report</span>
          {query.data?.expiresAt ? (
            <>
              <span aria-hidden="true">·</span>
              <span>Expires {new Date(query.data.expiresAt).toLocaleString()}</span>
            </>
          ) : null}
        </div>
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<Printer className="h-3.5 w-3.5" />}
          onClick={() => window.print()}
        >
          Print Statement
        </Button>
      </div>

      <ReportViewer
        report={query.data?.report}
        isLoading={query.isLoading}
        error={query.error}
        chartType={query.data?.report.chartType ?? 'bar'}
        chartContainerRef={chartRef}
        onRetry={() => void query.refetch()}
        readOnly
      />
    </div>
  );
}
