import { useEffect, useMemo, useRef, useState, type SetStateAction } from 'react';
import { nearestRoot } from '../audio/piano';
import { VocalizePlayer } from '../audio/scheduler';
import { expandPattern, getBaseRange, getSoundingRange, totalDurationSeconds } from '../audio/vocalize';
import { CATALOG } from '../content/catalog';
import { DEMO_LESSON } from '../content/demo';
import {
  DEFAULT_COUNT_IN_BEATS, MAJOR_OFFSETS, PRESETS, URL_CHAR_BUDGET, encodeLesson, formatNoteBR,
  patternLabel, salvageLesson, uid, validateLesson,
  type Block, type Lesson, type TextBlock, type VocalizeBlock,
} from '../domain/lesson';
import {
  ArrowRightIcon, CheckIcon, ChevronDownIcon, ChevronLeftIcon, ChevronUpIcon, InfoIcon, PlayIcon,
} from './components/icons';

const DRAFT_KEY = 'canto:draft:v1';
// 24–96 = faixa completa aceita pelo schema v1 (Dó0…Dó6 na notação adotada).
const NOTE_OPTIONS = Array.from({ length: 73 }, (_, i) => 24 + i);
const COUNT_IN_OPTIONS = [0, 2, DEFAULT_COUNT_IN_BEATS] as const;

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '0.0.0.0', '[::1]', '::1']);
const PRIVATE_IPV4 = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
const LINK_LOCAL_IPV4 = /^169\.254\./;

function isLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (LOCAL_HOSTNAMES.has(host)) return true;
  if (host.endsWith('.local')) return true;
  if (PRIVATE_IPV4.test(host) || LINK_LOCAL_IPV4.test(host)) return true;

  const ipv6 = host.replace(/^\[/, '').replace(/\]$/, '').split('%')[0];
  const firstHextet = ipv6.split(':')[0];
  // fc00::/7 (ULA) e fe80::/10 (link-local).
  return /^f[cd][0-9a-f]{2}$/.test(firstHextet) || /^fe[89ab][0-9a-f]$/.test(firstHextet);
}

function cloneDemo(): Lesson {
  return JSON.parse(JSON.stringify(DEMO_LESSON)) as Lesson;
}

function loadDraftInfo(): { lesson: Lesson; recovered: boolean } {
  let raw: string | null = null;
  try { raw = localStorage.getItem(DRAFT_KEY); } catch { raw = null; }
  if (!raw) return { lesson: cloneDemo(), recovered: false };
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return { lesson: cloneDemo(), recovered: false }; }
  try {
    return { lesson: validateLesson(parsed), recovered: false };
  } catch {
    // Estado intermediário de edição (ex.: padrão recém-limpo): recupera sem perder o trabalho.
    return { lesson: salvageLesson(parsed), recovered: true };
  }
}

export function Editor() {
  const [draftInfo] = useState(loadDraftInfo);
  const [lesson, setLessonState] = useState<Lesson>(draftInfo.lesson);
  const [preserveRecoveredDraft, setPreserveRecoveredDraft] = useState(draftInfo.recovered);
  const [copied, setCopied] = useState(false);
  const [copyMsg, setCopyMsg] = useState<string | null>(null);
  const linkRef = useRef<HTMLTextAreaElement>(null);
  const [previewPlayer] = useState(() => new VocalizePlayer());

  const previewRoots = useMemo(() => {
    const roots = new Set<number>();
    for (const block of lesson.blocks) {
      if (block.type !== 'vocalize') continue;
      try {
        for (const midi of expandPattern(block)) roots.add(nearestRoot(midi));
      } catch { /* bloco em edição: preview cai no synth */ }
    }
    return [...roots].sort((a, b) => a - b);
  }, [lesson.blocks]);

  useEffect(() => {
    if (previewRoots.length === 0) return;
    // Preview do professor usa o mesmo piano quando as amostras carregarem;
    // enquanto isso (ou se falhar), o player cai no synth.
    void previewPlayer.preloadPiano(previewRoots).catch(() => undefined);
  }, [previewPlayer, previewRoots]);

  const setLesson = (updater: SetStateAction<Lesson>) => {
    // Só libera o autosave após uma edição explícita: o raw recuperado pode ter mais
    // informação que o salvage e não deve ser sobrescrito na montagem/StrictMode.
    setPreserveRecoveredDraft(false);
    setLessonState(updater);
  };

  useEffect(() => {
    if (preserveRecoveredDraft) return;
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(lesson)); } catch { /* armazenamento cheio/privado */ }
  }, [lesson, preserveRecoveredDraft]);

  useEffect(() => () => { previewPlayer.dispose(); }, [previewPlayer]);

  const payload = useMemo(() => {
    try { return encodeLesson(lesson); } catch { return null; }
  }, [lesson]);
  const validationError = useMemo(() => {
    try { validateLesson(lesson); return null; }
    catch (e) { return e instanceof Error ? e.message : 'A lição ainda não é válida.'; }
  }, [lesson]);
  const fullUrl = payload ? `${window.location.origin}${window.location.pathname}#/a/${payload}` : '';
  const overBudget = fullUrl.length > URL_CHAR_BUDGET;
  const isLocalLink = isLocalHostname(window.location.hostname) || window.location.protocol === 'file:';

  const updateBlock = (id: string, patch: Partial<TextBlock> | Partial<VocalizeBlock>) =>
    setLesson((l) => ({
      ...l,
      blocks: l.blocks.map((b) => (b.id === id ? (Object.assign({}, b, patch) as Block) : b)),
    }));

  const moveBlock = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= lesson.blocks.length) {
      // Movimento no-op de borda não é edição: não chama setLesson nem libera
      // o autosave de um rascunho recuperado.
      return;
    }
    // Movimento real é edição explícita; passa por setLesson para liberar o autosave.
    setLesson((l) => {
      const blocks = [...l.blocks];
      [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
      return { ...l, blocks };
    });
  };

  const removeBlock = (id: string) =>
    setLesson((l) => ({ ...l, blocks: l.blocks.filter((b) => b.id !== id) }));

  const addText = (exerciseId: string) => {
    const cat = CATALOG.find((c) => c.id === exerciseId);
    if (!cat) return;
    const block: TextBlock = { type: 'text', id: uid(), exerciseId: cat.id, title: cat.title, instruction: cat.instruction };
    setLesson((l) => ({ ...l, blocks: [...l.blocks, block] }));
  };

  const addFreeText = () => {
    const block: TextBlock = { type: 'text', id: uid(), title: 'Novo exercício', instruction: '' };
    setLesson((l) => ({ ...l, blocks: [...l.blocks, block] }));
  };

  const addVocalize = () => {
    const block: VocalizeBlock = {
      type: 'vocalize', id: uid(), title: 'Novo vocalize', exercise: 'vibração de lábios',
      pattern: [0, 2, 4, 2, 0], lowMidi: 48, highMidi: 60, rangeMode: 'sounding',
      stepSemitones: 1, bpm: 72, beatsPerNote: 1, countInBeats: DEFAULT_COUNT_IN_BEATS, direction: 'asc-desc',
    };
    setLesson((l) => ({ ...l, blocks: [...l.blocks, block] }));
  };

  const copyLink = async () => {
    setCopyMsg(null);
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
      return;
    } catch {
      setCopied(false);
    }
    // Fallback (contexto não-seguro/iOS antigo): seleciona o link e tenta o comando legado.
    const ta = linkRef.current;
    if (ta) {
      ta.focus();
      ta.select();
      try {
        if (document.execCommand('copy')) {
          setCopyMsg('Link copiado para a área de transferência.');
          return;
        }
      } catch { /* cai na orientação manual abaixo */ }
    }
    setCopyMsg('Não consegui copiar automaticamente: o link ficou selecionado — copie manualmente e cole no WhatsApp do aluno.');
  };

  return (
    <main className="page wide">
      <header className="lesson-head">
        <p className="eyebrow">Modo professor</p>
        <h1>Montar lição</h1>
        <p className="muted">Defina padrão, extensão e velocidade de cada exercício. O aluno só abre o link e canta — sem escolher tom.</p>
        {preserveRecoveredDraft && (
          <p className="card caution" role="status">
            <InfoIcon size={18} />
            <span>
              Recuperamos o seu rascunho salvo, mas ele estava incompleto (ex.: exercício recém-apagado ou padrão vazio).
              Confira os exercícios abaixo antes de gerar o link. O texto original não será sobrescrito até você fazer uma edição.
            </span>
          </p>
        )}
      </header>

      <section className="card">
        <label className="field">
          Título da lição
          <input value={lesson.title} onChange={(e) => setLesson((l) => ({ ...l, title: e.target.value }))} placeholder="Ex.: Aquecimento — semana 3" />
        </label>
        <label className="field">
          Aluno (opcional)
          <input value={lesson.student ?? ''} onChange={(e) => setLesson((l) => ({ ...l, student: e.target.value || undefined }))} placeholder="Nome do aluno" />
        </label>
      </section>

      {lesson.blocks.map((block, i) => (
        <section key={block.id} className="card block-card editor-block">
          <div className="block-top">
            <span className="step-num">{i + 1}</span>
            <strong>{block.type === 'text' ? 'Exercício de texto' : 'Vocalize'}</strong>
            <div className="block-actions">
              <button type="button" className="btn small ghost" onClick={() => moveBlock(i, -1)} aria-label="Mover para cima"><ChevronUpIcon size={18} /></button>
              <button type="button" className="btn small ghost" onClick={() => moveBlock(i, 1)} aria-label="Mover para baixo"><ChevronDownIcon size={18} /></button>
              <button type="button" className="btn small danger-ghost" onClick={() => removeBlock(block.id)}>Remover</button>
            </div>
          </div>

          {block.type === 'text' ? (
            <>
              <label className="field">
                Exercício do catálogo
                <select
                  value={block.exerciseId ?? ''}
                  onChange={(e) => {
                    const cat = CATALOG.find((c) => c.id === e.target.value);
                    if (cat) updateBlock(block.id, { exerciseId: cat.id, title: cat.title, instruction: cat.instruction });
                    else updateBlock(block.id, { exerciseId: undefined });
                  }}
                >
                  <option value="">(texto livre)</option>
                  {CATALOG.map((c) => <option key={c.id} value={c.id}>{c.category} — {c.title}</option>)}
                </select>
              </label>
              <label className="field">
                Título
                <input value={block.title} onChange={(e) => updateBlock(block.id, { title: e.target.value })} />
              </label>
              <label className="field">
                Instrução para o aluno
                <textarea rows={3} value={block.instruction} onChange={(e) => updateBlock(block.id, { instruction: e.target.value })} />
              </label>
            </>
          ) : (
            <VocalizeEditor block={block} onChange={(patch) => updateBlock(block.id, patch)} player={previewPlayer} />
          )}
        </section>
      ))}

      <div className="add-row">
        <label className="field inline">
          + Exercício de texto
          <select defaultValue="" onChange={(e) => { if (e.target.value) { addText(e.target.value); e.target.value = ''; } }}>
            <option value="">Escolha do catálogo…</option>
            {CATALOG.map((c) => <option key={c.id} value={c.id}>{c.category} — {c.title}</option>)}
          </select>
        </label>
        <button type="button" className="btn ghost" onClick={addFreeText}>+ Texto livre</button>
        <button type="button" className="btn secondary" onClick={addVocalize}>+ Vocalize</button>
      </div>

      <section className="card link-card">
        <h2>Link do aluno</h2>
        {payload === null ? (
          <p className="caution"><InfoIcon size={18} /><span>A lição ainda não é válida: {validationError ?? 'confira os exercícios acima.'}</span></p>
        ) : (
          <>
            <textarea ref={linkRef} className="link-box" readOnly rows={3} value={fullUrl} onFocus={(e) => e.target.select()} />
            {copyMsg && <p className="muted" role="status">{copyMsg}</p>}
            <p className={`muted ${overBudget ? 'warn-text' : ''}`}>
              {fullUrl.length} caracteres na URL completa{overBudget ? ` — acima do orçamento recomendado (${URL_CHAR_BUDGET}). Remova blocos ou use textos mais curtos.` : ` (orçamento: até ${URL_CHAR_BUDGET}).`}
            </p>
            {isLocalLink && (
              <p className="caution" role="alert">
                <InfoIcon size={18} />
                <span>Este endereço é local ou pertence à sua rede e pode não abrir no celular do aluno. Use o endereço público do app antes de copiar o link.</span>
              </p>
            )}
            <div className="link-actions">
              <button type="button" className="btn" onClick={copyLink}>
                {copied ? <><CheckIcon size={18} /> Link copiado!</> : 'Copiar link para o aluno'}
              </button>
              <a className="btn secondary" href={`#/a/${payload}`}>Abrir como aluno <ArrowRightIcon size={18} /></a>
            </div>
            <p className="muted">Cole o link no WhatsApp do aluno. O rascunho fica salvo neste navegador.</p>
          </>
        )}
        <button
          type="button" className="btn ghost small"
          onClick={() => { if (window.confirm('Descartar o rascunho e voltar ao exemplo?')) setLesson(cloneDemo()); }}
        >
          Restaurar lição de exemplo
        </button>
      </section>

      <p className="center"><a className="back-link" href="#/"><ChevronLeftIcon size={18} /> Início</a></p>
    </main>
  );
}

export function VocalizeEditor({
  block, onChange, player,
}: {
  block: VocalizeBlock;
  onChange: (patch: Partial<VocalizeBlock>) => void;
  player: VocalizePlayer;
}) {
  let notes: number[] = [];
  let error: string | null = null;
  try { notes = expandPattern(block); } catch (e) { error = e instanceof Error ? e.message : 'Inválido.'; }
  const baseRange = getBaseRange(block);
  const soundingRange = getSoundingRange(block);
  const totalSeconds = totalDurationSeconds(notes.length, block.bpm, block.beatsPerNote, block.countInBeats);
  const roundedSeconds = Math.round(totalSeconds);
  const roundCount = block.pattern.length > 0 ? notes.length / block.pattern.length : 0;
  const standardCountIn = COUNT_IN_OPTIONS.some((value) => value === block.countInBeats);
  const rangesDiffer = baseRange.low !== soundingRange.low || baseRange.high !== soundingRange.high;

  const preview = () => {
    player.stop(false);
    player.play(block.pattern.map((o) => baseRange.low + o), block.bpm, block.beatsPerNote, {});
  };

  return (
    <>
      <label className="field">
        Título
        <input value={block.title} onChange={(e) => onChange({ title: e.target.value })} />
      </label>
      <label className="field">
        Som/exercício (ex.: vibração de lábios, vogal U)
        <input value={block.exercise ?? ''} onChange={(e) => onChange({ exercise: e.target.value })} />
      </label>

      <div className="field">
        <label htmlFor={`preset-${block.id}`}>Padrão pronto (graus da escala)</label>
        <select
          id={`preset-${block.id}`}
          value=""
          onChange={(e) => {
            const p = PRESETS.find((x) => x.id === e.target.value);
            if (p) onChange({ pattern: [...p.offsets] });
          }}
        >
          <option value="">Usar padrão pronto…</option>
          {PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <div className="pattern-row" aria-label={`Padrão atual: ${patternLabel(block.pattern)}`}>
          {block.pattern.map((off, idx) => (
            <button
              key={idx} type="button" className="pattern-chip"
              aria-label={`Remover nota ${idx + 1} (${patternLabel([off])}) do padrão`}
              title="Clique para remover esta nota"
              onClick={() => onChange({ pattern: block.pattern.filter((_, j) => j !== idx) })}
            >
              {patternLabel([off])} ×
            </button>
          ))}
        </div>
        <div className="degree-row">
          <span className="muted">Adicionar:</span>
          {MAJOR_OFFSETS.map((off, d) => (
            <button
              key={off} type="button" className="btn small secondary"
              aria-label={`Adicionar grau ${d + 1} ao padrão`}
              disabled={block.pattern.length >= 16}
              onClick={() => onChange({ pattern: [...block.pattern, off] })}
            >
              {d + 1}
            </button>
          ))}
          <button type="button" className="btn small ghost" onClick={() => onChange({ pattern: [0] })}>Limpar</button>
          <button type="button" className="btn small" onClick={preview}><PlayIcon size={16} /> Ouvir padrão</button>
        </div>
        {block.pattern.length >= 16 && (
          <p className="muted">Máximo de 16 notas no padrão — remova uma nota para adicionar outra.</p>
        )}
      </div>

      <label className="field">
        O que os limites da extensão representam?
        <select value={block.rangeMode} onChange={(e) => onChange({ rangeMode: e.target.value as VocalizeBlock['rangeMode'] })}>
          <option value="sounding">Notas cantadas — o padrão inteiro fica dentro dos limites</option>
          <option value="base">Notas-base das voltas — o padrão pode ultrapassar os limites</option>
        </select>
        <small className="muted">
          {block.rangeMode === 'sounding'
            ? 'Mais direto para delimitar a região vocal: a nota mais grave e a mais aguda ouvidas serão exatamente estas.'
            : 'Comum em vocalizes com oitava ou arpejos: você define a primeira e a última tônica; o desenho do exercício pode ir além delas.'}
        </small>
      </label>

      <div className="grid-2">
        <label className="field">
          {block.rangeMode === 'sounding' ? 'Nota cantada mais grave' : 'Primeira nota-base'}
          <select value={block.lowMidi} onChange={(e) => onChange({ lowMidi: Number(e.target.value) })}>
            {NOTE_OPTIONS.map((m) => <option key={m} value={m}>{formatNoteBR(m)}</option>)}
          </select>
        </label>
        <label className="field">
          {block.rangeMode === 'sounding' ? 'Nota cantada mais aguda' : 'Última nota-base'}
          <select value={block.highMidi} onChange={(e) => onChange({ highMidi: Number(e.target.value) })}>
            {NOTE_OPTIONS.map((m) => <option key={m} value={m}>{formatNoteBR(m)}</option>)}
          </select>
        </label>
        <label className="field">
          Sobe de quanto em quanto?
          <select value={block.stepSemitones} onChange={(e) => onChange({ stepSemitones: Number(e.target.value) })}>
            <option value={1}>Meio tom em meio tom (cromático)</option>
            <option value={2}>Tom em tom</option>
          </select>
        </label>
        <label className="field">
          Direção
          <select value={block.direction} onChange={(e) => onChange({ direction: e.target.value as VocalizeBlock['direction'] })}>
            <option value="asc-desc">Sobe até o topo e desce</option>
            <option value="asc">Sobe e termina no topo</option>
          </select>
        </label>
        <label className="field">
          Velocidade: {block.bpm} BPM
          <input type="range" min={40} max={160} step={1} value={block.bpm} onChange={(e) => onChange({ bpm: Number(e.target.value) })} />
        </label>
        <label className="field">
          Tempos por nota
          <select value={block.beatsPerNote} onChange={(e) => onChange({ beatsPerNote: Number(e.target.value) })}>
            <option value={0.5}>½ tempo (rápido)</option>
            <option value={1}>1 tempo</option>
            <option value={2}>2 tempos (nota longa)</option>
          </select>
        </label>
        <label className="field">
          Contagem preparatória
          <select value={block.countInBeats} onChange={(e) => onChange({ countInBeats: Number(e.target.value) })}>
            {COUNT_IN_OPTIONS.map((value) => (
              <option key={value} value={value}>{value === 0 ? 'Sem contagem' : `${value} tempos`}</option>
            ))}
            {!standardCountIn && (
              <option value={block.countInBeats}>{block.countInBeats} tempos (legado)</option>
            )}
          </select>
        </label>
      </div>

      {error ? (
        <p className="caution"><InfoIcon size={18} /><span>{error}</span></p>
      ) : (
        <div className="muted">
          <p>
            Sequência completa: {notes.length} notas em {roundCount} {roundCount === 1 ? 'volta' : 'voltas'} + {block.countInBeats} cliques, ≈{Math.floor(roundedSeconds / 60)}min {String(roundedSeconds % 60).padStart(2, '0')}s
          </p>
          <p>
            Extensão cantada: <strong>{formatNoteBR(soundingRange.low)} → {formatNoteBR(soundingRange.high)}</strong>
            {rangesDiffer && ` · bases ${formatNoteBR(baseRange.low)} → ${formatNoteBR(baseRange.high)}`}
          </p>
          {baseRange.low === baseRange.high && (
            <p>O padrão já ocupa toda a extensão. Aumente o agudo se quiser repetir o exercício em outras bases.</p>
          )}
        </div>
      )}
    </>
  );
}
