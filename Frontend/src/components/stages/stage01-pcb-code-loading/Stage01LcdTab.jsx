import React from 'react';

const LCD_POSITIONS = [
  [
    { pos: 'Position1', pcbaId: 'ZG00681228', ledCounts: [16, 5, 81], flipped: false },
    { pos: 'Position3', pcbaId: 'ZG00681226', ledCounts: [16, 7, 13], flipped: false }
  ],
  [
    { pos: 'Position2', pcbaId: 'ZG00681227', ledCounts: [16, 32, 24], flipped: true },
    { pos: 'Position4', pcbaId: 'ZG00681225', ledCounts: [14, 3, 26], flipped: true }
  ]
];

/**
 * Renders a crisp 7-segment digit (rotated -90deg in the LCD strip).
 * Segments: a(top), b(tr), c(br), d(bottom), e(bl), f(tl), g(mid)
 */
function SevenSegGlyph({ x, y, segments = ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }) {
  const active = new Set(segments);
  const color = '#111827';
  const off = 'rgba(17,24,39,0.06)';
  return (
    <g transform={`translate(${x}, ${y})`}>
      {/* a */}
      <polygon points="2,0 12,0 10,2.5 4,2.5" fill={active.has('a') ? color : off} />
      {/* b */}
      <polygon points="12.5,0.5 12.5,9.5 10,7.5 10,2.5" fill={active.has('b') ? color : off} />
      {/* c */}
      <polygon points="12.5,10.5 12.5,19.5 10,17.5 10,12.5" fill={active.has('c') ? color : off} />
      {/* d */}
      <polygon points="2,20 12,20 10,17.5 4,17.5" fill={active.has('d') ? color : off} />
      {/* e */}
      <polygon points="1.5,10.5 1.5,19.5 4,17.5 4,12.5" fill={active.has('e') ? color : off} />
      {/* f */}
      <polygon points="1.5,0.5 1.5,9.5 4,7.5 4,2.5" fill={active.has('f') ? color : off} />
      {/* g */}
      <polygon points="2.5,10 4.5,8.7 9.5,8.7 11.5,10 9.5,11.3 4.5,11.3" fill={active.has('g') ? color : off} />
    </g>
  );
}

function LcdStrip({ variant, flipped }) {
  // Alternating segment patterns matching the PCBA camera capture
  const glyphPatterns =
    variant === 1
      ? [
          ['a', 'f', 'e', 'd'],
          ['b', 'c', 'g', 'f'],
          ['a', 'b', 'g', 'e', 'd'],
          ['f', 'g', 'b', 'c'],
          ['a', 'f', 'g', 'c', 'd'],
          ['e', 'f', 'a'],
          ['b', 'c', 'd', 'e', 'g']
        ]
      : [
          ['a', 'b', 'c'],
          ['f', 'e', 'd', 'g'],
          ['a', 'f', 'g', 'c'],
          ['b', 'c', 'd', 'e'],
          ['a', 'b', 'g', 'e'],
          ['f', 'e', 'd', 'c'],
          ['a', 'b', 'c', 'd', 'g']
        ];

  return (
    <div
      className="border"
      style={{
        height: '210px',
        backgroundColor: '#c9d1cd',
        borderColor: '#64748b',
        overflow: 'hidden',
        transform: flipped ? 'rotate(180deg)' : 'none'
      }}
    >
      <svg width="100%" height="100%" viewBox="0 0 82 210" preserveAspectRatio="none">
        <defs>
          <linearGradient id={`lcdBg-${variant}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#d4dcd8" />
            <stop offset="50%" stopColor="#c5ceca" />
            <stop offset="100%" stopColor="#b8c2be" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="82" height="210" fill={`url(#lcdBg-${variant})`} />

        {variant === 1 ? (
          <>
            {/* Top-to-bottom vertical labels on left edge */}
            <g transform="translate(10, 14) rotate(-90)">
              <text x="0" y="0" fontSize="8" fontWeight="700" fill="#1e293b" fontFamily="sans-serif">LV</text>
              <text x="26" y="0" fontSize="8" fontWeight="700" fill="#1e293b" fontFamily="sans-serif">OL</text>
              <text x="52" y="0" fontSize="8" fontWeight="700" fill="#1e293b" fontFamily="sans-serif">HI</text>
            </g>
            {/* Top-right unit & mode indicators */}
            <text x="22" y="16" fontSize="8" fontWeight="700" fill="#1e293b" fontFamily="sans-serif">IM</text>
            <text x="22" y="29" fontSize="9" fontWeight="800" fill="#0f172a" fontFamily="sans-serif">MD</text>
            <text x="48" y="14" fontSize="7" fontWeight="700" fill="#1e293b" fontFamily="sans-serif">Post</text>
            <text x="58" y="34" fontSize="11" fontWeight="800" fill="#0f172a" fontFamily="sans-serif">kAh</text>

            {/* Bottom icons */}
            <polygon points="8,196 18,196 13,186" fill="#111827" />
            <circle cx="13" cy="172" r="4.5" fill="none" stroke="#111827" strokeWidth="1.6" />
            <path d="M10 148 L15 140 L13 140 L17 132" stroke="#111827" strokeWidth="1.6" fill="none" />
          </>
        ) : (
          <>
            <text x="6" y="16" fontSize="8" fontWeight="700" fill="#1e293b" fontFamily="sans-serif">EX</text>
            <text x="6" y="32" fontSize="8" fontWeight="700" fill="#1e293b" fontFamily="sans-serif">NC</text>
            <text x="6" y="50" fontSize="8" fontWeight="700" fill="#1e293b" fontFamily="sans-serif">PN</text>
            <text x="6" y="68" fontSize="8" fontWeight="700" fill="#1e293b" fontFamily="sans-serif">HV</text>
            <text x="54" y="20" fontSize="8" fontWeight="700" fill="#1e293b" fontFamily="sans-serif">Pre</text>
            <text x="56" y="42" fontSize="12" fontWeight="800" fill="#0f172a" fontFamily="sans-serif">C W r</text>

            {/* Bottom BP + OK */}
            <text x="6" y="198" fontSize="13" fontWeight="900" fill="#0f172a" fontFamily="sans-serif">BP</text>
            <circle cx="13" cy="174" r="5" fill="none" stroke="#111827" strokeWidth="1.5" />
            <text x="9.5" y="176.5" fontSize="5.5" fontWeight="800" fill="#111827" fontFamily="sans-serif">OK</text>
          </>
        )}

        {/* Dedicated non-overlapping 7-segment digit stack */}
        <g transform="translate(26, 46)">
          {glyphPatterns.map((segs, idx) => (
            <g key={idx} transform={`translate(22, ${idx * 22 + 16}) rotate(-90)`}>
              <SevenSegGlyph x={0} y={0} segments={segs} />
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}

export default function Stage01LcdTab() {
  return (
    <div className="d-flex flex-column gap-2">
      {LCD_POSITIONS.map((pair, rowIdx) => (
        <div key={`lcd-row-${rowIdx}`} className="row g-2">
          {pair.map((item) => (
            <div key={item.pos} className="col-12 col-xl-6">
              <div className="border rounded-1 p-2 bg-light" style={{ borderColor: '#94a3b8' }}>
                <div className="text-center fw-bold pb-1" style={{ fontSize: '12px', color: '#0f172a' }}>
                  {item.pos}
                </div>

                <div className="d-flex align-items-stretch gap-1">
                  {/* 4 LCD Strips */}
                  {[
                    { label: 'LCD1(Template)', color: '#2563eb', variant: 1 },
                    { label: 'LCD1(RealTime)', color: '#2563eb', variant: 1 },
                    { label: 'LCD2(Template)', color: '#334155', variant: 2 },
                    { label: 'LCD2(RealTime)', color: '#334155', variant: 2 }
                  ].map((col, idx) => (
                    <div key={`${item.pos}-${col.label}-${idx}`} style={{ flex: '1 1 0', minWidth: 0 }}>
                      <div
                        className="text-truncate fw-semibold mb-1"
                        style={{ fontSize: '9.5px', color: col.color }}
                        title={col.label}
                      >
                        {col.label}
                      </div>
                      <LcdStrip variant={col.variant} flipped={item.flipped} />
                    </div>
                  ))}

                  {/* LED Sensor Column */}
                  <div style={{ width: '48px', flexShrink: 0 }}>
                    <div className="fw-semibold mb-1 text-center" style={{ fontSize: '9.5px', color: '#dc2626' }}>
                      LED
                    </div>
                    <div className="d-flex flex-column justify-content-between" style={{ height: '210px' }}>
                      {item.ledCounts.map((cnt, ledIdx) => (
                        <div key={`${item.pos}-led-${ledIdx}`} className="text-center">
                          <div
                            className="border mx-auto d-flex align-items-center justify-content-center"
                            style={{
                              width: '44px',
                              height: '46px',
                              background:
                                ledIdx === 0
                                  ? 'radial-gradient(circle, #ef4444 18%, #270909 55%, #09090b 100%)'
                                  : ledIdx === 1
                                  ? 'radial-gradient(circle, #ffffff 35%, #cbd5e1 75%, #475569 100%)'
                                  : 'radial-gradient(circle, #ffffff 28%, #f87171 60%, #7f1d1d 100%)',
                              borderColor: '#dc2626'
                            }}
                          />
                          <div className="font-monospace fw-semibold mt-1" style={{ fontSize: '9.5px', color: '#334155', lineHeight: 1 }}>
                            {cnt}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* PCBAID Barcode Column */}
                  <div style={{ width: '88px', flexShrink: 0 }}>
                    <div className="fw-semibold mb-1 text-center" style={{ fontSize: '9.5px', color: '#dc2626' }}>
                      PCBAID
                    </div>
                    <div
                      className="border d-flex align-items-center justify-content-center p-1"
                      style={{
                        height: '210px',
                        background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 60%, #334155 100%)',
                        borderColor: '#475569'
                      }}
                    >
                      <div
                        className="bg-white d-flex flex-row align-items-center justify-content-center px-1 py-2 shadow-sm"
                        style={{ width: '78%', height: '88%', borderRadius: '2px' }}
                      >
                        <div
                          className="fw-bold font-monospace text-dark"
                          style={{
                            writingMode: 'vertical-rl',
                            fontSize: '15px',
                            letterSpacing: '0.5px',
                            lineHeight: 1
                          }}
                        >
                          {item.pcbaId}
                        </div>
                        <div
                          className="ms-1"
                          style={{
                            width: '18px',
                            height: '90%',
                            backgroundImage:
                              'repeating-linear-gradient(to bottom, #000 0px, #000 2px, #fff 2px, #fff 3.5px, #000 3.5px, #000 4.5px, #fff 4.5px, #fff 7px, #000 7px, #000 9px, #fff 9px, #fff 10.5px)'
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
