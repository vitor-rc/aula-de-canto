import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { VocalizePlayer } from '../audio/scheduler';
import { expandPattern, getBaseRange, getSoundingRange } from '../audio/vocalize';
import { DEMO_LESSON } from '../content/demo';
import { encodeLesson, type VocalizeBlock } from '../domain/lesson';
import { Editor, VocalizeEditor } from './Editor';
import { Player, TextPractice, VocalizePractice } from './Player';

function visibleText(html: string): string {
  return html
    .replace(/<!--.*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function demoVocalize(index = 1): VocalizeBlock {
  const block = DEMO_LESSON.blocks[index];
  if (block.type !== 'vocalize') throw new Error('esperava vocalize');
  return block;
}

function practiceMarkup(
  block: VocalizeBlock,
  phase: 'idle' | 'count-in' | 'playing' | 'ended' | 'interrupted',
  options: { countdown?: number | null; curIndex?: number } = {},
): string {
  const notes = expandPattern(block);
  const sounding = getSoundingRange(block);
  const base = getBaseRange(block);
  return renderToStaticMarkup(
    <VocalizePractice
      block={block}
      notes={notes}
      index={2}
      total={3}
      done={false}
      phase={phase}
      countdown={options.countdown ?? null}
      curIndex={options.curIndex ?? -1}
      pianoState="piano"
      pianoLoaded={5}
      pianoTotal={5}
      volume={0.8}
      lowMidi={sounding.low}
      highMidi={sounding.high}
      baseLowMidi={base.low}
      baseHighMidi={base.high}
      error={null}
      onBack={() => undefined}
      onPlay={() => undefined}
      onStop={() => undefined}
      onDone={() => undefined}
      onNext={() => undefined}
      onPreview={() => undefined}
      onVolume={() => undefined}
    />,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('renderização do player', () => {
  it('mostra a visão geral em lista única na ordem da lição', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
    const text = visibleText(renderToStaticMarkup(<Player payload={encodeLesson(DEMO_LESSON)} />));
    expect(text).toContain('Sua lição de canto');
    expect(text).toContain('Continuar');
    expect(text).not.toContain('Vocalizes');
    expect(text).not.toContain('Leitura e respiração');
    const textIndex = text.indexOf('Respiração diafragmática');
    const firstVocalize = text.indexOf('Vibração de lábios');
    const secondVocalize = text.indexOf('Vocalize na vogal U');
    expect(textIndex).toBeGreaterThan(-1);
    expect(firstVocalize).toBeGreaterThan(textIndex);
    expect(secondVocalize).toBeGreaterThan(firstVocalize);
    expect(text).toContain('1 Respiração diafragmática');
    expect(text).toContain('2 Vibração de lábios');
    expect(text).toContain('3 Vocalize na vogal U');
    expect(text).toContain('Respiração');
    expect(text).toContain('Vocalize');
    expect(text).toContain('1 · 2 · 3 · 2 · 1 · 72 BPM');
  });

  it('mostra a prática idle com meta, partitura, nota e piano', () => {
    const markup = practiceMarkup(demoVocalize(), 'idle');
    const text = visibleText(markup);
    expect(text).toContain('Dó2 → Dó3');
    expect(text).toContain('72 BPM');
    expect(text).toContain('bases Dó2–Sol#2');
    expect(text).toContain('5 notas/volta');
    expect(text).toContain('17 voltas');
    expect(text).toContain('≈73 s');
    expect(text).not.toContain('85 notas');
    expect(text).toContain('Dó2');
    expect(text).toContain('nota 1 de 85');
    expect(text).toContain('volta 1 de 17');
    expect(text).toContain('Ouvir e cantar');
    expect(text).toContain('Marcar feito');
    expect(text).toContain('Próximo');
    expect(text).toContain('Piano');
    expect(markup).toContain('data-clef="bass"');
  });

  it('mostra a nota ativa no estado playing', () => {
    const text = visibleText(practiceMarkup(demoVocalize(), 'playing', { curIndex: 1 }));
    expect(text).toContain('Ré2');
    expect(text).toContain('nota 2 de 85');
    expect(text).toContain('Parar');
  });

  it('mostra o overlay 3-2-1 sem tratar a primeira nota como ativa', () => {
    const text = visibleText(practiceMarkup(demoVocalize(), 'count-in', { countdown: 3 }));
    expect(text).toContain('Prepare-se 3');
    expect(text).toContain('A primeira nota entra depois do “1”');
    expect(text).not.toContain('nota 1 de 45');
  });

  it('mostra Começando quando o count-in é 0', () => {
    const noCount = JSON.parse(JSON.stringify(demoVocalize())) as VocalizeBlock;
    noCount.countInBeats = 0;
    const text = visibleText(practiceMarkup(noCount, 'count-in', { countdown: null }));
    expect(text).toContain('Começando…');
    expect(text).not.toContain('nota 1 de 85');
  });

  it('mostra count-in legado 4 na prática', () => {
    const legacy = JSON.parse(JSON.stringify(demoVocalize())) as VocalizeBlock;
    legacy.countInBeats = 4;
    const text = visibleText(practiceMarkup(legacy, 'count-in', { countdown: 4 }));
    expect(text).toContain('Prepare-se 4');
  });

  it('mostra Muito bem no fim e o banner de interrupção', () => {
    const ended = visibleText(practiceMarkup(demoVocalize(), 'ended'));
    expect(ended).toContain('Muito bem!');
    expect(ended).toContain('Repetir');
    const interrupted = visibleText(practiceMarkup(demoVocalize(), 'interrupted'));
    expect(interrupted).toContain('Pausado porque você saiu do app');
    expect(interrupted).toContain('Recomeçar');
  });

  it('renderiza a prática de texto sem piano', () => {
    const block = DEMO_LESSON.blocks[0];
    if (block.type !== 'text') throw new Error('esperava texto');
    const text = visibleText(renderToStaticMarkup(
      <TextPractice
        block={block} index={1} total={3} done={false}
        onBack={() => undefined} onDone={() => undefined} onNext={() => undefined}
      />,
    ));
    expect(text).toContain('Respiração');
    expect(text).toContain('Antes de cantar');
    expect(text).toContain('Mão na barriga');
    expect(text).toContain('Marcar feito');
    expect(text).toContain('Próximo');
    expect(text).not.toContain('Piano');
  });

  it('tolera progresso local corrompido', () => {
    vi.stubGlobal('localStorage', { getItem: () => 'null', setItem: () => undefined });
    expect(() => renderToStaticMarkup(<Player payload={encodeLesson(DEMO_LESSON)} />)).not.toThrow();
  });
});

describe('navegação do aluno', () => {
  it('não convida o aluno a abrir o editor dentro da lição', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
    vi.stubGlobal('window', { location: { hash: `#/a/${encodeLesson(DEMO_LESSON)}` } });
    const text = visibleText(renderToStaticMarkup(<App />));
    expect(text).toContain('Sua lição de canto');
    expect(text).not.toContain('Sou professor');
  });
});

describe('renderização do editor', () => {
  it('oferece os dois modos, texto livre e alerta contra link localhost', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
    vi.stubGlobal('window', {
      location: { origin: 'http://localhost:5173', pathname: '/', hostname: 'localhost', protocol: 'http:' },
      confirm: () => true,
    });
    const text = visibleText(renderToStaticMarkup(<Editor />));
    expect(text).toContain('O que os limites da extensão representam?');
    expect(text).toContain('Notas cantadas — o padrão inteiro fica dentro dos limites');
    expect(text).toContain('Notas-base das voltas — o padrão pode ultrapassar os limites');
    expect(text).toContain('+ Texto livre');
    expect(text).toContain('Este endereço é local ou pertence à sua rede');
  });

  it('avisa quando o padrão consome toda a extensão e gera uma só volta', () => {
    const original = DEMO_LESSON.blocks[2];
    if (original.type !== 'vocalize') throw new Error('esperava vocalize');
    const block = { ...original, rangeMode: 'sounding' as const };
    const text = visibleText(renderToStaticMarkup(
      <VocalizeEditor block={block} onChange={() => undefined} player={new VocalizePlayer()} />,
    ));
    expect(text).toContain('7 notas em 1 volta');
    expect(text).toContain('O padrão já ocupa toda a extensão');
  });

  it('mantém a opção legada de 4 tempos no seletor de count-in', () => {
    const raw = JSON.parse(JSON.stringify(DEMO_LESSON)) as typeof DEMO_LESSON;
    const vocalize = raw.blocks[1];
    if (vocalize.type !== 'vocalize') throw new Error('esperava vocalize');
    vocalize.countInBeats = 4;
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(raw), setItem: () => undefined });
    vi.stubGlobal('window', {
      location: { origin: 'https://app.example', pathname: '/', hostname: 'app.example', protocol: 'https:' },
      confirm: () => true,
    });
    const text = visibleText(renderToStaticMarkup(<Editor />));
    expect(text).toContain('Sem contagem');
    expect(text).toContain('2 tempos');
    expect(text).toContain('3 tempos');
    expect(text).toContain('4 tempos (legado)');
  });

  it('mostra o aviso de rascunho recuperado no editor', () => {
    const raw = JSON.stringify({
      v: 1,
      title: 'Rascunho em edição',
      blocks: [{
        type: 'vocalize', id: 'rascunho', title: 'Rascunho', pattern: [],
        lowMidi: 48, highMidi: 60, bpm: 72, stepSemitones: 1, beatsPerNote: 1, direction: 'asc',
      }],
    });
    vi.stubGlobal('localStorage', { getItem: () => raw, setItem: () => undefined });
    vi.stubGlobal('window', {
      location: { origin: 'https://app.example', pathname: '/', hostname: 'app.example', protocol: 'https:' },
      confirm: () => true,
    });
    const text = visibleText(renderToStaticMarkup(<Editor />));
    expect(text).toContain('Recuperamos o seu rascunho salvo');
    expect(text).toContain('não será sobrescrito até você fazer uma edição');
  });

  it('alerta também para endereço de rede privada', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
    vi.stubGlobal('window', {
      location: { origin: 'http://192.168.1.10:5173', pathname: '/', hostname: '192.168.1.10', protocol: 'http:' },
      confirm: () => true,
    });
    const text = visibleText(renderToStaticMarkup(<Editor />));
    expect(text).toContain('Este endereço é local ou pertence à sua rede');
  });

  it.each(['macbook.local', '169.254.10.20', '[fd00::1]', '[fe80::1]'])(
    'alerta para host local/link-local %s',
    (hostname) => {
      vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
      vi.stubGlobal('window', {
        location: { origin: `http://${hostname}:5173`, pathname: '/', hostname, protocol: 'http:' },
        confirm: () => true,
      });
      const text = visibleText(renderToStaticMarkup(<Editor />));
      expect(text).toContain('Este endereço é local ou pertence à sua rede');
    },
  );
});
