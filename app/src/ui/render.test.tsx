import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { VocalizePlayer } from '../audio/scheduler';
import { expandPattern, getBaseRange, getSoundingRange } from '../audio/vocalize';
import { DEMO_LESSON } from '../content/demo';
import { encodeLesson, formatNoteBR, type Lesson, type VocalizeBlock } from '../domain/lesson';
import { Editor, VocalizeEditor } from './Editor';
import { LessonOverview, Player, TextPractice, VocalizePractice } from './Player';
import { baseOfCurrentVolta } from './musicVisual';
import { PianoKeyboard } from './components/PianoKeyboard';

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
  options: { countdown?: number | null; curIndex?: number; inGap?: boolean } = {},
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
      inGap={options.inGap ?? false}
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
    const secondVocalize = text.indexOf('Arpejo de oitava');
    const thirdVocalize = text.indexOf('Contagem 1·3·5·3·1');
    const fourthVocalize = text.indexOf('Nota longa no topo');
    expect(textIndex).toBeGreaterThan(-1);
    expect(firstVocalize).toBeGreaterThan(textIndex);
    expect(secondVocalize).toBeGreaterThan(firstVocalize);
    expect(thirdVocalize).toBeGreaterThan(secondVocalize);
    expect(fourthVocalize).toBeGreaterThan(thirdVocalize);
    expect(text).toContain('1 Respiração diafragmática');
    expect(text).toContain('2 Vibração de lábios');
    expect(text).toContain('3 Arpejo de oitava');
    expect(text).toContain('4 Contagem 1·3·5·3·1');
    expect(text).toContain('5 Nota longa no topo');
    expect(text).toContain('Respiração');
    expect(text).toContain('Vocalize');
    expect(text).toContain('1 · 2 · 3 · 2 · 1 · 80 BPM');
    expect(text).toContain('1 · 3 · 5 · 8 · 3 · 5 · 3 · 1 · 80 BPM');
    expect(text).toContain('1 · 3 · 5 · 3 · 1 · 80 BPM');
  });

  it('mostra a lição concluída e o convite para revisar', () => {
    const done = Object.fromEntries(DEMO_LESSON.blocks.map((block) => [block.id, true]));
    const text = visibleText(renderToStaticMarkup(
      <LessonOverview lesson={DEMO_LESSON} done={done} onOpen={() => undefined} />,
    ));
    expect(text).toContain('Lição concluída');
    expect(text).toContain('Revisar do início');
    expect(text).toContain('Você concluiu todos os exercícios');
    expect(text).toContain('5 de 5 feitos');
  });

  it('mostra um estado vazio legível quando a lição não tem exercícios', () => {
    const empty: Lesson = { v: 1, title: 'Lição sem exercícios', blocks: [] };
    const text = visibleText(renderToStaticMarkup(
      <LessonOverview lesson={empty} done={{}} onOpen={() => undefined} />,
    ));
    expect(text).toContain('Nada por aqui ainda');
    expect(text).toContain('Peça um link novo');
  });


  it('mostra a prática idle com meta, partitura, nota e piano', () => {
    const markup = practiceMarkup(demoVocalize(), 'idle');
    const text = visibleText(markup);
    expect(text).toContain('Dó2 → Dó3');
    expect(text).toContain('80 BPM');
    expect(text).toContain('bases Dó2–Sol#2');
    expect(text).toContain('≈90 s');
    expect(text).not.toContain('85 notas');
    expect(text).toContain('Dó2');
    expect(text).toContain('pronto');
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
    expect(text).toContain('Entra em Dó2');
    expect(text).toContain('A primeira nota entra depois do “1”');
    expect(text).not.toContain('nota 1 de 45');
  });

  it('mostra count-in legado 4 na prática', () => {
    const legacy = JSON.parse(JSON.stringify(demoVocalize())) as VocalizeBlock;
    legacy.countInBeats = 4;
    const text = visibleText(practiceMarkup(legacy, 'count-in', { countdown: 4 }));
    expect(text).toContain('Prepare-se 4');
  });

  it('mostra a nota longa da demo com figura aberta', () => {
    const markup = practiceMarkup(demoVocalize(4), 'idle');
    expect(visibleText(markup)).toContain('Nota longa no topo');
    expect(markup).toContain('staff-notehead outline');
  });

  it('desenha 1,5 tempo como nota pontuada', () => {
    const block = { ...demoVocalize(), noteBeats: [1.5, 1, 1, 1, 1] };
    const markup = practiceMarkup(block, 'idle');
    expect((markup.match(/class="staff-dot"/g) ?? []).length).toBeGreaterThan(0);
    expect(markup).not.toContain('staff-notehead outline');
  });

  it('anima a nota ativa com progresso e transferência para a próxima', () => {
    const markup = practiceMarkup(demoVocalize(), 'playing', { curIndex: 1 });
    expect(markup).toContain('staff-note-halo');
    expect(markup).toContain('staff-note-progress');
    expect(markup).toContain('staff-transfer-path');
    expect(markup).toContain('--note-ms');
    expect(markup).toContain('750ms');
    expect(markup).not.toContain('staff-next-ring');
    expect(markup).not.toContain('staff-note is-next');
  });

  it('não anima nem pontilha a próxima nota no estado inicial', () => {
    const markup = practiceMarkup(demoVocalize(), 'idle');
    expect(markup).not.toContain('staff-note-halo');
    expect(markup).not.toContain('staff-note-progress');
    expect(markup).not.toContain('staff-note is-next');
  });

  it('permite ouvir as notas da partitura quando a lição está parada', () => {
    const markup = practiceMarkup(demoVocalize(), 'idle');
    expect((markup.match(/class="staff-note-hit"/g) ?? []).length).toBe(5);
    expect(markup).toContain('role="button"');
    expect(markup).toContain('Ouvir Dó2, grau 1');
    expect(markup).toContain('class="staff-note-hit-ring"');
    expect(markup).toContain('toque nas notas');
  });

  it('não deixa a partitura clicável durante a execução', () => {
    const markup = practiceMarkup(demoVocalize(), 'playing', { curIndex: 1 });
    expect(markup).not.toContain('staff-note-hit');
    expect(markup).not.toContain('toque nas notas');
  });

  it('omite a linha de extensão quando a faixa cantada passa do teclado de uma oitava', () => {
    const markup = practiceMarkup(demoVocalize(4), 'idle');
    expect(visibleText(markup)).toContain('Ré2 → Ré4');
    expect(markup).not.toContain('piano-extent');
  });

  it('mostra Respire durante a passagem e a próxima nota', () => {
    const markup = practiceMarkup(demoVocalize(), 'playing', { curIndex: 4, inGap: true });
    const text = visibleText(markup);
    expect(text).toContain('Respire');
    expect(text).toContain('prepare a próxima volta');
    expect(text).toContain('Dó#2');
    expect(text).toContain('Próxima: Dó#2');
    expect(text).not.toContain('nota 5 de 85');
    expect(markup).toContain('piano-black is-next');
    expect(markup).toContain('data-volta="2"');
    expect(markup).toContain('staff-volta-seg is-neighbor');
    expect(markup).toContain('staff-base-label');
  });

  it('mostra Muito bem no fim e o banner de interrupção', () => {
    const block = demoVocalize();
    const endedMarkup = practiceMarkup(block, 'ended');
    const ended = visibleText(endedMarkup);
    expect(ended).toContain('Muito bem!');
    expect(ended).toContain('Repetir');
    expect(ended).toContain('Próximo exercício');
    expect((endedMarkup.match(/volta-seg is-done/g) ?? []).length).toBe(17);
    expect((endedMarkup.match(/class="staff-note-hit"/g) ?? []).length).toBe(5);
    const notes = expandPattern(block);
    const lastBase = baseOfCurrentVolta(notes, block.pattern, notes.length - 1);
    expect(endedMarkup).toContain(`uma volta a partir de ${formatNoteBR(lastBase)}`);
    const interrupted = visibleText(practiceMarkup(block, 'interrupted'));
    expect(interrupted).toContain('Pausado porque você saiu do app');
    expect(interrupted).toContain('Recomeçar');
  });

  it('mostra a faixa completa do piano com a extensão do exercício', () => {
    const markup = renderToStaticMarkup(
      <PianoKeyboard
        anchorMidi={50} activeMidi={50} nextMidi={52}
        lowMidi={50} highMidi={62} interactive
      />,
    );
    expect(markup).toContain('Ré2 a Ré3');
    expect(markup).toContain('data-midi="62"');
  });

  it('permite ouvir notas fora da extensão quando o piano está ocioso', () => {
    const markup = renderToStaticMarkup(
      <PianoKeyboard
        anchorMidi={48} activeMidi={null} nextMidi={null}
        lowMidi={48} highMidi={60} interactive
      />,
    );
    expect(markup).toContain('data-midi="36"');
    expect(markup).toContain('fora da extensão');
    expect(markup).not.toMatch(/data-midi="36"[^>]*disabled/);
  });

  it('mantém o tab stop na nota atual e não no início da faixa', () => {
    const markup = renderToStaticMarkup(
      <PianoKeyboard
        anchorMidi={60} activeMidi={null} nextMidi={null}
        lowMidi={48} highMidi={60} interactive
      />,
    );
    expect(markup).toMatch(/data-midi="60"[^>]*tabindex="0"/);
    expect(markup).not.toMatch(/data-midi="36"[^>]*tabindex="0"/);
  });

  it('expõe a nota atual do piano para leitores de tela quando não interativo', () => {
    const markup = renderToStaticMarkup(
      <PianoKeyboard
        anchorMidi={60} activeMidi={60} nextMidi={62}
        lowMidi={60} highMidi={72} interactive={false}
      />,
    );
    expect(markup).toContain('role="img"');
    expect(markup).toContain('Nota atual Dó3, próxima Ré3');
    expect(markup).not.toContain('role="group"');
    expect(markup).toContain('tabindex="-1"');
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
    expect(text).toContain('A extensão é a região que o aluno canta');
    expect(text).toContain('A nota mais grave e a mais aguda cantadas');
    expect(text).toContain('A primeira e a última base do exercício');
    expect(text).toContain('+ Texto livre');
    expect(text).toContain('Este endereço é local ou pertence à sua rede');
    expect(text).toContain('Endereço local — confira antes de copiar');
    expect(text).toContain('Copiar link');
  });

  it('oferece duração por nota, graus abaixo da base e passagem com acorde', () => {
    const text = visibleText(renderToStaticMarkup(
      <VocalizeEditor block={demoVocalize()} onChange={() => undefined} player={new VocalizePlayer()} />,
    ));
    expect(text).toContain('Duração padrão (sem ajuste por nota)');
    expect(text).toContain('Trocar o padrão reinicia as durações por nota');
    expect(text).toContain('Duração nota a nota');
    expect(text).toContain('1,5 tempos');
    expect(text).toContain('Segure uma nota específica');
    expect(text).toContain('Abaixo da base');
    expect(text).toContain('7↓');
    expect(text).toContain('7↓ é um semitom abaixo da base');
    expect(text).toContain('2↓ é a segunda uma oitava abaixo');
    expect(text).toContain('9 é a nona; 12 é a oitava e a quinta acima');
    expect(text).toContain('Outra nota (fora dos graus)');
    expect(text).toContain('+18 = uma oitava e meia cromática');
    expect(text).toContain('Respiração entre voltas');
    expect(text).toContain('Acorde na passagem');
    expect(text).toContain('Dois ataques (tchan, tchan)');
    expect(text).toContain('Ouvir com passagem');
    expect(text).toContain('16 passagens de 2 tempos');
  });

  it('avisa quando o padrão consome toda a extensão e gera uma só volta', () => {
    const original = DEMO_LESSON.blocks[2];
    if (original.type !== 'vocalize') throw new Error('esperava vocalize');
    const block = { ...original, rangeMode: 'sounding' as const };
    const text = visibleText(renderToStaticMarkup(
      <VocalizeEditor block={block} onChange={() => undefined} player={new VocalizePlayer()} />,
    ));
    expect(text).toContain('8 notas em 1 volta');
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
