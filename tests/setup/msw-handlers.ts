import { http, HttpResponse } from 'msw';

export const defaultMswHandlers = [
  http.get('http://127.0.0.1:3000/api/health', () =>
    HttpResponse.json({
      success: true,
      data: {
        status: 'ok',
        version: '1.10.0',
        timestamp: '2026-12-16T00:00:00.000Z',
      },
      error: null,
      meta: null,
    }),
  ),
  http.get('/api/health', () =>
    HttpResponse.json({
      success: true,
      data: {
        status: 'ok',
        version: '1.10.0',
        timestamp: '2026-12-16T00:00:00.000Z',
      },
      error: null,
      meta: null,
    }),
  ),
  http.get('/api/auth/me', () =>
    HttpResponse.json({
      success: true,
      data: {
        user: {
          id: 'user_test_1',
          name: 'Test Ledger User',
          email: 'test@finflow.app',
          currency: 'INR',
          role: 'user',
        },
      },
      error: null,
      meta: null,
    }),
  ),
];
