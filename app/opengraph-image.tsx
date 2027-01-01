import { ImageResponse } from 'next/og';

/**
 * The link preview image every route inherits unless it sets its own. Prerendered
 * at build time, so no request pays for it. Colours are the light palette tokens
 * (cream, ink, accent): a preview card is not theme aware.
 */
export const alt = 'DishLog: menu checklist and shared table';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: 24,
          background: '#FAF7F2',
          padding: '80px 88px',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            fontSize: 34,
            fontWeight: 700,
            color: '#C85A32',
          }}
        >
          DishLog
        </div>
        <div style={{ fontSize: 78, fontWeight: 800, color: '#231B16', lineHeight: 1.1 }}>
          Check off dishes. Remember the good ones.
        </div>
        <div style={{ fontSize: 36, color: '#6E6259', lineHeight: 1.35 }}>
          Venue menus, dish ratings and a shared table bill split, by code.
        </div>
      </div>
    ),
    size
  );
}
