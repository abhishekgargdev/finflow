import { ImageResponse } from 'next/og';
import type { NextRequest } from 'next/server';

export const runtime = 'edge';

/**
 * Dynamic Open Graph & Twitter card PNG generator (1200x630).
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const title = (searchParams.get('title') ?? 'FinFlow').slice(0, 80);
  const subtitle = (
    searchParams.get('subtitle') ??
    'Integer-accurate personal finance workspace for accounts, budgets, investments, and offline capture.'
  ).slice(0, 150);
  const section = (searchParams.get('section') ?? 'Personal Finance PWA').slice(0, 36);
  const rawCover = searchParams.get('cover');
  const safeCover =
    rawCover && /^https:\/\/res\.cloudinary\.com\/[a-z0-9_-]+\//i.test(rawCover) ? rawCover : null;

  return new ImageResponse(
    (
      <div
        style={{
          height: '100%',
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px',
          backgroundColor: '#070d1b',
          backgroundImage:
            'radial-gradient(circle at 12% 10%, rgba(56,189,248,0.22), transparent 45%), radial-gradient(circle at 88% 85%, rgba(52,211,153,0.16), transparent 45%)',
          color: '#f1f5f9',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                width: '54px',
                height: '54px',
                borderRadius: '14px',
                backgroundColor: 'rgba(56,189,248,0.14)',
                border: '1px solid rgba(56,189,248,0.35)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg width="30" height="30" viewBox="0 0 32 32" fill="none">
                <path
                  d="M6 21L13 14L18 18L26 10"
                  stroke="#38bdf8"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M21 10H26V15"
                  stroke="#34d399"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="6" cy="21" r="2.2" fill="#34d399" />
              </svg>
            </div>
            <span style={{ fontSize: '28px', fontWeight: 700, letterSpacing: '-0.02em' }}>
              FinFlow
            </span>
          </div>
          <span
            style={{
              fontSize: '18px',
              color: '#94a3b8',
              letterSpacing: '0.02em',
            }}
          >
            {section}
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '32px',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '20px',
              maxWidth: safeCover ? '680px' : '960px',
            }}
          >
            <div
              style={{
                fontSize: safeCover ? '48px' : '58px',
                fontWeight: 700,
                lineHeight: 1.12,
                letterSpacing: '-0.03em',
                color: '#f8fafc',
              }}
            >
              {title}
            </div>
            <div
              style={{
                fontSize: '26px',
                lineHeight: 1.45,
                color: '#cbd5e1',
              }}
            >
              {subtitle}
            </div>
          </div>
          {safeCover ? (
            <img
              src={safeCover}
              alt=""
              width={320}
              height={240}
              style={{
                borderRadius: '20px',
                objectFit: 'cover',
                border: '1px solid rgba(148,163,184,0.28)',
              }}
            />
          ) : null}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: '1px solid rgba(148,163,184,0.2)',
            paddingTop: '24px',
            fontSize: '18px',
            color: '#94a3b8',
          }}
        >
          <span>Multi-Currency Ledger · Portfolio XIRR · Google Sheets Sync · Offline PWA</span>
          <span style={{ color: '#34d399', fontWeight: 600 }}>finflow.app</span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    },
  );
}
