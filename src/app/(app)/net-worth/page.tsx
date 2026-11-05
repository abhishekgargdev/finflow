import type { Metadata } from 'next';
import { NetWorthWorkspace } from '@/modules/networth/components';

export const metadata: Metadata = {
  title: 'Net Worth | FinFlow',
  description:
    'Consolidated net worth across liquid accounts, market investments, physical assets, liabilities, and borrowed loans.',
};

export default function NetWorthPage() {
  return <NetWorthWorkspace />;
}
