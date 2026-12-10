// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { mswServer } from '../setup/msw-server';

function SampleHealthBadge({ status }: { status: string }) {
  return (
    <div role="status" aria-label="Service status">
      <span>{status}</span>
    </div>
  );
}

describe('Tooling Smoke: React Testing Library + MSW', () => {
  it('renders React components and supports jest-dom assertions', () => {
    render(<SampleHealthBadge status="operational" />);
    expect(screen.getByRole('status', { name: 'Service status' })).toHaveTextContent('operational');
  });

  it('intercepts HTTP calls via MSW and allows per-test overrides', async () => {
    mswServer.use(
      http.get('http://127.0.0.1:3000/api/health', () =>
        HttpResponse.json({
          success: true,
          data: { status: 'mocked-ok', version: '1.10.0' },
          error: null,
          meta: null,
        }),
      ),
    );

    const response = await fetch('http://127.0.0.1:3000/api/health');
    const json = (await response.json()) as { success: boolean; data: { status: string } };
    expect(json.success).toBe(true);
    expect(json.data.status).toBe('mocked-ok');
  });
});
