import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { formatNoteBR } from '../../domain/lesson';
import {
  clefForNotes, degreeForOffset, ledgerLines, staffPoint, STAFF_BOTTOM, STAFF_HEIGHT,
  STAFF_SPACE, STAFF_TOP, STAFF_WIDTH, type Clef, type StaffPoint,
} from '../musicVisual';

interface VocalizeStaffProps {
  pattern: number[];
  baseMidi: number;
  activePatternIndex?: number | null;
  nextPatternIndex?: number | null;
  /** Duração de cada nota do padrão, em tempos. */
  noteBeats: number[];
  idleFirst?: boolean;
  dimmed?: boolean;
  /** BPM do exercício; define a duração visual da nota ativa. */
  bpm: number;
  /** Volta vizinha à direita: oculta a clave e encosta as notas na borda. */
  compactLeading?: boolean;
  /** Clave fixa do exercício (calculada sobre todas as notas, não só esta volta). */
  clef?: Clef;
  title: string;
  description: string;
  /** Fora da execução, cada nota da volta atual toca o som ao ser clicada. */
  interactive?: boolean;
  onPreview?: (midi: number) => void;
}

type NoteShape = 'eighth' | 'quarter' | 'dotted-quarter' | 'half' | 'dotted-half' | 'whole';

function shapeForBeats(beats: number): NoteShape {
  if (beats <= 0.75) return 'eighth';
  if (beats < 1.5) return 'quarter';
  if (beats <= 1.5) return 'dotted-quarter';
  if (beats < 2.5) return 'half';
  if (beats <= 3.5) return 'dotted-half';
  return 'whole';
}

// Treble clef path: Wikimedia Commons, File:Treble_clef.svg, author Tlusťa,
// public domain. Bass clef path: Wikimedia Commons, File:Bass_clef.svg,
// author Tlusťa, public domain. Atribuição completa em app/public/NOTICE.txt.
const TREBLE_CLEF_PATH = 'M 2002,7851 C 1941,7868 1886,7906 1835,7964 C 1784,8023 1759,8088 1759,8158 C 1759,8202 1774,8252 1803,8305 C 1832,8359 1876,8398 1933,8423 C 1952,8427 1961,8437 1961,8451 C 1961,8456 1954,8461 1937,8465 C 1846,8442 1771,8393 1713,8320 C 1655,8246 1625,8162 1623,8066 C 1626,7963 1657,7867 1716,7779 C 1776,7690 1853,7627 1947,7590 L 1878,7235 C 1724,7363 1599,7496 1502,7636 C 1405,7775 1355,7926 1351,8089 C 1353,8162 1368,8233 1396,8301 C 1424,8370 1466,8432 1522,8489 C 1635,8602 1782,8661 1961,8667 C 2022,8663 2087,8652 2157,8634 L 2002,7851 z M 2074,7841 L 2230,8610 C 2384,8548 2461,8413 2461,8207 C 2452,8138 2432,8076 2398,8021 C 2365,7965 2321,7921 2265,7889 C 2209,7857 2146,7841 2074,7841 z M 1869,6801 C 1902,6781 1940,6746 1981,6697 C 2022,6649 2062,6592 2100,6528 C 2139,6463 2170,6397 2193,6330 C 2216,6264 2227,6201 2227,6143 C 2227,6118 2225,6093 2220,6071 C 2216,6035 2205,6007 2186,5988 C 2167,5970 2143,5960 2113,5960 C 2053,5960 1999,5997 1951,6071 C 1914,6135 1883,6211 1861,6297 C 1838,6384 1825,6470 1823,6557 C 1828,6656 1844,6737 1869,6801 z M 1806,6859 C 1761,6697 1736,6532 1731,6364 C 1732,6256 1743,6155 1764,6061 C 1784,5967 1813,5886 1851,5816 C 1888,5746 1931,5693 1979,5657 C 2022,5625 2053,5608 2070,5608 C 2083,5608 2094,5613 2104,5622 C 2114,5631 2127,5646 2143,5666 C 2262,5835 2322,6039 2322,6277 C 2322,6390 2307,6500 2277,6610 C 2248,6719 2205,6823 2148,6920 C 2090,7018 2022,7103 1943,7176 L 2024,7570 C 2068,7565 2098,7561 2115,7561 C 2191,7561 2259,7577 2322,7609 C 2385,7641 2439,7684 2483,7739 C 2527,7793 2561,7855 2585,7925 C 2608,7995 2621,8068 2621,8144 C 2621,8262 2590,8370 2528,8467 C 2466,8564 2373,8635 2248,8681 C 2256,8730 2270,8801 2291,8892 C 2311,8984 2326,9057 2336,9111 C 2346,9165 2350,9217 2350,9268 C 2350,9347 2331,9417 2293,9479 C 2254,9541 2202,9589 2136,9623 C 2071,9657 1999,9674 1921,9674 C 1811,9674 1715,9643 1633,9582 C 1551,9520 1507,9437 1503,9331 C 1506,9284 1517,9240 1537,9198 C 1557,9156 1584,9122 1619,9096 C 1653,9069 1694,9055 1741,9052 C 1780,9052 1817,9063 1852,9084 C 1886,9106 1914,9135 1935,9172 C 1955,9209 1966,9250 1966,9294 C 1966,9353 1946,9403 1906,9444 C 1866,9485 1815,9506 1754,9506 L 1731,9506 C 1770,9566 1834,9597 1923,9597 C 1968,9597 2014,9587 2060,9569 C 2107,9550 2146,9525 2179,9493 C 2212,9461 2234,9427 2243,9391 C 2260,9350 2268,9293 2268,9222 C 2268,9174 2263,9126 2254,9078 C 2245,9031 2231,8968 2212,8890 C 2193,8813 2179,8753 2171,8712 C 2111,8727 2049,8735 1984,8735 C 1875,8735 1772,8713 1675,8668 C 1578,8623 1493,8561 1419,8481 C 1346,8401 1289,8311 1248,8209 C 1208,8108 1187,8002 1186,7892 C 1190,7790 1209,7692 1245,7600 C 1281,7507 1327,7419 1384,7337 C 1441,7255 1500,7180 1561,7113 C 1623,7047 1704,6962 1806,6859 z';
const BASS_CLEF_PATH = 'M 1239,8245 C 1397,8138 1515,8057 1591,8001 C 1667,7946 1747,7877 1829,7795 C 1911,7713 1980,7620 2036,7517 C 2080,7441 2118,7353 2149,7253 C 2180,7154 2196,7058 2199,6967 C 2199,6882 2188,6801 2165,6725 C 2143,6648 2105,6585 2051,6534 C 1997,6484 1927,6459 1840,6459 C 1756,6459 1677,6476 1603,6509 C 1530,6543 1478,6597 1449,6673 C 1449,6680 1445,6689 1439,6702 C 1441,6718 1449,6730 1464,6739 C 1479,6748 1492,6752 1504,6752 C 1510,6752 1527,6749 1553,6743 C 1580,6737 1602,6733 1620,6733 C 1673,6733 1720,6752 1763,6789 C 1805,6826 1826,6871 1826,6924 C 1826,6962 1815,6998 1794,7031 C 1773,7064 1744,7091 1707,7110 C 1670,7130 1629,7139 1585,7139 C 1505,7139 1437,7115 1381,7066 C 1326,7016 1298,6953 1298,6874 C 1298,6773 1329,6686 1390,6612 C 1452,6538 1530,6483 1626,6446 C 1721,6408 1817,6390 1915,6390 C 2022,6390 2124,6417 2219,6472 C 2315,6526 2390,6601 2446,6694 C 2502,6788 2531,6888 2531,6996 C 2531,7188 2467,7366 2339,7531 C 2211,7696 2053,7839 1864,7961 C 1738,8044 1534,8156 1253,8297 L 1239,8245 z M 2628,6698 C 2628,6662 2641,6632 2667,6608 C 2692,6583 2723,6571 2760,6571 C 2792,6571 2822,6585 2849,6612 C 2876,6638 2889,6669 2889,6703 C 2889,6739 2875,6770 2849,6795 C 2821,6819 2790,6831 2755,6831 C 2718,6831 2688,6819 2664,6792 C 2640,6766 2628,6735 2628,6698 z M 2628,7222 C 2628,7186 2641,7155 2665,7131 C 2690,7106 2721,7094 2760,7094 C 2792,7094 2821,7107 2849,7134 C 2875,7161 2889,7190 2889,7222 C 2889,7261 2876,7292 2851,7317 C 2825,7342 2795,7355 2760,7355 C 2721,7355 2690,7342 2665,7318 C 2641,7294 2628,7262 2628,7222 z';

interface ClefGlyph {
  path: string;
  viewBox: string;
  ratio: number;
  x: number;
  y: number;
  height: number;
}

const CLEF_GLYPHS: Record<Clef, ClefGlyph> = {
  treble: { path: TREBLE_CLEF_PATH, viewBox: '1140 5540 1540 4200', ratio: 1540 / 4200, x: 24, y: 78, height: 64 },
  bass: { path: BASS_CLEF_PATH, viewBox: '1180 6320 1780 2050', ratio: 1780 / 2050, x: 18, y: 82, height: 60 },
};

function Clef({ clef }: { clef: Clef }) {
  const glyph = CLEF_GLYPHS[clef];
  return (
    <svg
      x={glyph.x} y={glyph.y} width={glyph.height * glyph.ratio} height={glyph.height}
      viewBox={glyph.viewBox} preserveAspectRatio="xMidYMid meet" overflow="visible"
      aria-hidden="true"
    >
      <path d={glyph.path} fill="currentColor" />
    </svg>
  );
}

const TRANSFER_POINTS = 72;
const TRANSFER_RADIUS = 14;

function easeInOutCubic(value: number): number {
  return value < 0.5
    ? 4 * value * value * value
    : 1 - Math.pow(-2 * value + 2, 3) / 2;
}

function pointsOnArc(
  cx: number, cy: number, startFraction: number, endFraction: number,
): Array<{ x: number; y: number }> {
  return Array.from({ length: TRANSFER_POINTS + 1 }, (_, index) => {
    const fraction = startFraction + (endFraction - startFraction) * (index / TRANSFER_POINTS);
    const angle = -Math.PI / 2 + Math.PI * 2 * fraction;
    return {
      x: cx + TRANSFER_RADIUS * Math.cos(angle),
      y: cy + TRANSFER_RADIUS * Math.sin(angle),
    };
  });
}

function pointsOnCurve(
  fromX: number, fromY: number, toX: number, toY: number,
): Array<{ x: number; y: number }> {
  const controlX = (fromX + toX) / 2;
  const controlY = Math.min(fromY, toY) - Math.max(10, Math.min(26, Math.abs(toX - fromX) * 0.16));
  return Array.from({ length: TRANSFER_POINTS + 1 }, (_, index) => {
    const t = index / TRANSFER_POINTS;
    const inverse = 1 - t;
    return {
      x: inverse * inverse * fromX + 2 * inverse * t * controlX + t * t * toX,
      y: inverse * inverse * fromY + 2 * inverse * t * controlY + t * t * toY,
    };
  });
}

function pathFromPoints(points: Array<{ x: number; y: number }>): string {
  return points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
    .join(' ');
}

function transferPath(
  fromX: number, fromY: number, toX: number, toY: number,
  startFraction: number, progress: number,
): string {
  const arcStart = pointsOnArc(fromX, fromY, 0, startFraction);
  const curve = pointsOnCurve(fromX, fromY, toX, toY);
  const arcEnd = pointsOnArc(toX, toY, 0, 0.09);
  const toCurve = easeInOutCubic(Math.min(1, progress / 0.62));
  const toNext = easeInOutCubic(Math.max(0, (progress - 0.62) / 0.38));
  const points = arcStart.map((start, index) => {
    const middle = curve[index];
    let x = start.x + (middle.x - start.x) * toCurve;
    let y = start.y + (middle.y - start.y) * toCurve;
    if (toNext > 0) {
      x += (arcEnd[index].x - x) * toNext;
      y += (arcEnd[index].y - y) * toNext;
    }
    return { x, y };
  });
  return pathFromPoints(points);
}

/** O anel de progresso se desenrola em linha, viaja e se recolhe no anel seguinte. */
function StaffTransfer({
  fromX, fromY, toX, toY, durationMs,
}: {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  durationMs: number;
}) {
  const pathRef = useRef<SVGPathElement>(null);
  const transferMs = Math.min(320, Math.max(120, durationMs * 0.32), durationMs * 0.72);
  const delayMs = Math.max(0, durationMs - transferMs);
  const startFraction = durationMs > 0 ? Math.min(0.92, delayMs / durationMs) : 0;

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const path = pathRef.current;
    if (!path) return;
    const scroller = path.ownerSVGElement;
    let frame = 0;
    let timer = 0;
    const start = () => {
      if (!path.isConnected) return;
      const progress = scroller?.querySelector<SVGElement>('.staff-note.is-active .staff-note-progress');
      if (progress) progress.style.display = 'none';
      path.style.opacity = '1';
      const startedAt = performance.now();
      const animate = (now: number) => {
        if (!path.isConnected) return;
        const t = Math.min(1, (now - startedAt) / transferMs);
        path.setAttribute('d', transferPath(fromX, fromY, toX, toY, startFraction, t));
        path.style.opacity = String(t > 0.86 ? Math.max(0, 1 - (t - 0.86) / 0.14) : 1);
        if (t < 1) frame = requestAnimationFrame(animate);
      };
      frame = requestAnimationFrame(animate);
    };
    timer = window.setTimeout(start, delayMs);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [delayMs, fromX, fromY, startFraction, toX, toY, transferMs]);

  return (
    <path
      ref={pathRef}
      className="staff-transfer-path"
      d={transferPath(fromX, fromY, toX, toY, startFraction, 0)}
      aria-hidden="true"
    />
  );
}

function NoteGlyph({
  x, midi, note, shape, className, accidental, clef,
}: {
  x: number;
  midi: number;
  note: StaffPoint;
  shape: NoteShape;
  className: string;
  accidental: '♯' | null;
  clef: Clef;
}) {
  const stemUp = note.y >= (STAFF_TOP + STAFF_BOTTOM) / 2;
  const stemX = x + (stemUp ? 5.8 : -5.8);
  const stemY = note.y + (stemUp ? -34 : 34);
  const isHalf = shape === 'half' || shape === 'dotted-half' || shape === 'whole';
  const hasStem = shape !== 'whole';
  const isDotted = shape === 'dotted-quarter' || shape === 'dotted-half';
  return (
    <g className={className}>
      {note.y < STAFF_TOP - 1 || note.y > STAFF_BOTTOM + 1
        ? ledgerLines(midi, clef).map((lineY) => (
            <line key={lineY} x1={x - 10} x2={x + 10} y1={lineY} y2={lineY} className="staff-ledger" />
          ))
        : null}
      {accidental && (
        <text x={x - 16.5} y={note.y + 4} textAnchor="middle" className="staff-accidental">
          {accidental}
        </text>
      )}
      <ellipse
        cx={x} cy={note.y} rx={6.7} ry={4.75}
        transform={`rotate(-18 ${x} ${note.y})`}
        className={isHalf ? 'staff-notehead outline' : 'staff-notehead'}
      />
      {isDotted && <circle cx={x + 9} cy={note.y} r={1.8} className="staff-dot" />}
      {hasStem && <line x1={stemX} x2={stemX} y1={note.y} y2={stemY} className="staff-stem" />}
      {shape === 'eighth' && (
        <path
          d={stemUp ? `M ${stemX} ${stemY} q 10 5 9 16` : `M ${stemX} ${stemY} q 10 -5 9 -16`}
          className="staff-flag"
        />
      )}
    </g>
  );
}

export function VocalizeStaff({
  pattern, baseMidi, activePatternIndex = null, nextPatternIndex = null,
  noteBeats, idleFirst = false, dimmed = false, clef, title, description, compactLeading = false,
  interactive = false, onPreview, bpm,
}: VocalizeStaffProps) {
  const titleId = useId();
  const descId = useId();
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [previewToken, setPreviewToken] = useState(0);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fixedClef = clef ?? clefForNotes(pattern.map((offset) => baseMidi + offset));
  const count = pattern.length;
  const left = compactLeading ? 24 : 88;
  const right = STAFF_WIDTH - 24;
  const span = count > 1 ? (right - left) / (count - 1) : 0;

  useEffect(() => () => {
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
  }, []);

  const playPreview = (index: number, midi: number) => {
    onPreview?.(midi);
    setPreviewIndex(index);
    setPreviewToken((token) => token + 1);
    if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    previewTimerRef.current = setTimeout(() => {
      setPreviewIndex(null);
      previewTimerRef.current = null;
    }, 460);
  };

  const focusIndex = activePatternIndex ?? previewIndex;
  const focusMs = activePatternIndex !== null
    ? Math.max(180, Math.round((noteBeats[activePatternIndex] ?? 1) * 60000 / Math.max(30, bpm)))
    : previewIndex !== null ? 450 : 0;

  let transfer: { x: number; y: number; dx: number; dy: number } | null = null;
  if (
    activePatternIndex !== null
    && nextPatternIndex !== null
    && nextPatternIndex === activePatternIndex + 1
    && pattern[activePatternIndex] !== undefined
    && pattern[nextPatternIndex] !== undefined
  ) {
    const from = staffPoint(baseMidi + pattern[activePatternIndex], fixedClef);
    const to = staffPoint(baseMidi + pattern[nextPatternIndex], fixedClef);
    const x1 = left + activePatternIndex * span;
    const x2 = left + nextPatternIndex * span;
    transfer = { x: x1, y: from.y, dx: x2 - x1, dy: to.y - from.y };
  }

  return (
    <svg
      className={`vocalize-staff ${dimmed ? 'is-dimmed' : ''}`}
      viewBox={`0 0 ${STAFF_WIDTH} ${STAFF_HEIGHT}`}
      role={interactive ? 'group' : 'img'}
      aria-labelledby={interactive ? titleId : `${titleId} ${descId}`}
      aria-describedby={interactive ? descId : undefined}
      data-clef={fixedClef}
      style={{ '--note-ms': `${focusMs}ms` } as CSSProperties}
    >
      <title id={titleId}>{title}</title>
      <desc id={descId}>{description}</desc>

      {[0, 1, 2, 3, 4].map((index) => {
        const y = STAFF_TOP + index * STAFF_SPACE;
        return <line key={y} x1={20} x2={STAFF_WIDTH - 16} y1={y} y2={y} className="staff-line" />;
      })}
      {!compactLeading && <Clef clef={fixedClef} />}

      {transfer && (
        <StaffTransfer
          key={`${activePatternIndex}-${nextPatternIndex}`}
          fromX={transfer.x} fromY={transfer.y}
          toX={transfer.x + transfer.dx} toY={transfer.y + transfer.dy}
          durationMs={focusMs}
        />
      )}

      {pattern.map((offset, index) => {
        const midi = baseMidi + offset;
        const note = staffPoint(midi, fixedClef);
        const x = left + index * span;
        const hitWidth = Math.max(26, Math.min(64, span > 0 ? span * 0.94 : 64));
        const hitHeight = 76;
        const classes = [
          'staff-note',
          index === focusIndex ? 'is-active' : '',
          activePatternIndex !== null && index < activePatternIndex ? 'is-past' : '',
          idleFirst && index === 0 && activePatternIndex === null && previewIndex === null ? 'is-idle-first' : '',
        ].filter(Boolean).join(' ');
        return (
          <g key={index} className={classes}>
            <NoteGlyph
              x={x} midi={midi} note={note} shape={shapeForBeats(noteBeats[index] ?? 1)} className=""
              accidental={note.accidental} clef={fixedClef}
            />
            {index === focusIndex && (
              <g key={`focus-${focusIndex}-${previewToken}`}>
                <circle cx={x} cy={note.y} r={12.5} className="staff-note-halo" />
                <circle
                  cx={x} cy={note.y} r={14} pathLength={100}
                  transform={`rotate(-90 ${x} ${note.y})`}
                  className="staff-note-progress"
                />
              </g>
            )}
            {idleFirst && index === 0 && activePatternIndex === null && previewIndex === null && (
              <circle cx={x} cy={note.y} r={11} className="staff-idle-ring" />
            )}
            <text
              x={x} y={STAFF_HEIGHT - 14} textAnchor="middle"
              className={`staff-degree ${index === focusIndex ? 'is-active' : ''}`}
            >
              {degreeForOffset(offset)}
            </text>
            {interactive && (
              <>
                <rect
                  className="staff-note-hit"
                  x={x - hitWidth / 2}
                  y={note.y - hitHeight / 2}
                  width={hitWidth}
                  height={hitHeight}
                  rx={10}
                  role="button"
                  tabIndex={0}
                  aria-label={`Ouvir ${formatNoteBR(midi)}, grau ${degreeForOffset(offset)}`}
                  onClick={() => playPreview(index, midi)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      playPreview(index, midi);
                    }
                  }}
                >
                  <title>Ouvir {formatNoteBR(midi)}</title>
                </rect>
                <circle cx={x} cy={note.y} r={13} className="staff-note-hit-ring" />
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}
