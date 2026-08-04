'use client';

import { GoogleSheetsConnectionCard } from '@/modules/google-sheets/components/google-sheets-connection-card';

export function IntegrationsTab() {
  return (
    <div className="space-y-6">
      <GoogleSheetsConnectionCard />
    </div>
  );
}
