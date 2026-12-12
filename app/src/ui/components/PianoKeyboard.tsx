import { formatNoteBR } from '../../domain/lesson';
import {
  BLACK_KEY_OFFSETS, WHITE_KEY_OFFSETS, keyboardOctaveLabel, keyboardWindow,
} from '../musicVisual';

interface PianoKeyboardProps {
  anchorMidi?: number;
  activeMidi?: number | null;
  nextMidi?: number | null;
  lowMidi: number;
  highMidi: number;
  interactive: boolean;
  onPreview?: (midi: number) => void;
}

const BLACK_KEY_AFTER_WHITE: Record<number, number> = { 1: 0, 3: 1, 6: 3, 8: 4, 10: 5 };

export function PianoKeyboard({
  anchorMidi, activeMidi = null, nextMidi = null, lowMidi, highMidi, interactive, onPreview,
}: PianoKeyboardProps) {
  const window = keyboardWindow(anchorMidi ?? activeMidi ?? nextMidi ?? lowMidi);
  const inRange = (midi: number) => midi >= lowMidi && midi <= highMidi;
  const keyClass = (midi: number, base: string) => [
    base,
    activeMidi === midi ? 'is-active' : '',
    nextMidi === midi ? 'is-next' : '',
    inRange(midi) ? '' : 'is-outside',
  ].filter(Boolean).join(' ');

  const whiteMidis = WHITE_KEY_OFFSETS.map((offset) => window.startMidi + offset);
  const inRangeWhites = whiteMidis
    .map((midi, index) => ({ midi, index }))
    .filter(({ midi }) => inRange(midi));
  const extentStyle = inRangeWhites.length > 0
    ? {
        left: `${(inRangeWhites[0].index / 8) * 100}%`,
        width: `${((inRangeWhites[inRangeWhites.length - 1].index - inRangeWhites[0].index + 1) / 8) * 100}%`,
      }
    : undefined;

  return (
    <section className={`piano-card ${interactive ? '' : 'is-decorative'}`} aria-hidden={!interactive}>
      <div className="piano-head">
        <div>
          <span className="piano-eyebrow">Piano</span>
          <strong className="piano-octave">{keyboardOctaveLabel(window.startMidi)}</strong>
        </div>
        {interactive && <span className="piano-hint">Toque para ouvir</span>}
      </div>

      <div className="piano-keyboard">
        <div className="piano-white-row">
          {whiteMidis.map((midi) => (
            interactive ? (
              <button
                key={midi}
                type="button"
                className={keyClass(midi, 'piano-key piano-white')}
                aria-label={`Ouvir ${formatNoteBR(midi)}`}
                disabled={!inRange(midi)}
                onClick={() => onPreview?.(midi)}
              >
                <span>{formatNoteBR(midi)}</span>
              </button>
            ) : (
              <span key={midi} className={keyClass(midi, 'piano-key piano-white')} aria-hidden="true">
                <span>{formatNoteBR(midi)}</span>
              </span>
            )
          ))}
        </div>

        {BLACK_KEY_OFFSETS.map((offset) => {
          const midi = window.startMidi + offset;
          const afterWhite = BLACK_KEY_AFTER_WHITE[offset] ?? 0;
          const left = `${((afterWhite + 1) / 8) * 100}%`;
          return interactive ? (
            <button
              key={midi}
              type="button"
              className={keyClass(midi, 'piano-key piano-black')}
              style={{ left }}
              aria-label={`Ouvir ${formatNoteBR(midi)}`}
              disabled={!inRange(midi)}
              onClick={() => onPreview?.(midi)}
            />
          ) : (
            <span
              key={midi}
              className={keyClass(midi, 'piano-key piano-black')}
              style={{ left }}
              aria-hidden="true"
            />
          );
        })}

        {extentStyle && (
          <div className="piano-extent" style={extentStyle} aria-hidden="true">
            <span className="piano-extent-tick" />
            <span className="piano-extent-line" />
            <span className="piano-extent-tick" />
            <span className="piano-extent-label">extensão</span>
          </div>
        )}
      </div>
    </section>
  );
}
