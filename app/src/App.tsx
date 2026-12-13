import { useEffect, useMemo, useState } from 'react';
import { DEMO_LESSON } from './content/demo';
import { encodeLesson, extractPayload } from './domain/lesson';
import { ArrowRightIcon, InfoIcon, MusicMarkIcon, PlayIcon } from './ui/components/icons';
import { Editor } from './ui/Editor';
import { Player } from './ui/Player';

type Route =
  | { name: 'home' }
  | { name: 'editor' }
  | { name: 'player'; payload: string };

function parseRoute(hash: string): Route {
  const h = hash.replace(/^#/, '');
  if (h.startsWith('/criar')) return { name: 'editor' };
  if (h.startsWith('/a/')) {
    const raw = h.slice(3);
    try {
      return { name: 'player', payload: decodeURIComponent(raw) };
    } catch {
      return { name: 'player', payload: raw }; // Player mostra o erro legível
    }
  }
  return { name: 'home' };
}

function HeroIllustration() {
  return (
    <div className="hero-art" aria-hidden="true">
      <svg viewBox="0 0 360 170" role="presentation">
        <rect x="10" y="8" width="340" height="154" rx="20" className="hero-art-frame" />
        <g className="hero-art-staff">
          {[0, 1, 2, 3, 4].map((line) => (
            <line key={line} x1="54" x2="306" y1={48 + line * 12} y2={48 + line * 12} />
          ))}
        </g>
        <g className="hero-art-note">
          <ellipse cx="106" cy="82" rx="8" ry="5.4" transform="rotate(-16 106 82)" />
          <line x1="114" x2="114" y1="82" y2="46" />
          <ellipse cx="170" cy="62" rx="8" ry="5.4" transform="rotate(-16 170 62)" />
          <line x1="178" x2="178" y1="62" y2="26" />
          <ellipse cx="234" cy="88" rx="8" ry="5.4" transform="rotate(-16 234 88)" />
          <line x1="242" x2="242" y1="88" y2="52" />
        </g>
        <g className="hero-art-piano">
          <rect x="62" y="116" width="236" height="32" rx="7" />
          {[0, 1, 2, 3, 4, 5, 6].map((key) => (
            <line key={key} x1={80 + key * 30} x2={80 + key * 30} y1="116" y2="148" />
          ))}
          <rect x="91" y="116" width="17" height="20" rx="3" />
          <rect x="143" y="116" width="17" height="20" rx="3" />
          <rect x="203" y="116" width="17" height="20" rx="3" />
          <rect x="249" y="116" width="17" height="20" rx="3" />
        </g>
      </svg>
    </div>
  );
}

function Home() {
  const demoPayload = useMemo(() => encodeLesson(DEMO_LESSON), []);
  const [paste, setPaste] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);

  const openPasted = () => {
    const payload = extractPayload(paste);
    if (!payload) {
      setPasteError('Cole o link inteiro que o professor enviou.');
      return;
    }
    window.location.hash = `/a/${payload}`;
  };

  return (
    <main className="page home-page">
      <header className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Estudos de canto</p>
          <h1>Seu treino, como o professor preparou.</h1>
          <p className="lead">
            Exercícios de respiração, dicção e vocalizes <strong>na sua extensão e na sua velocidade</strong> —
            definidos pelo professor. Você abre o link, aperta o play e canta junto.
          </p>
        </div>
        <HeroIllustration />
      </header>

      <section className="home-grid">
        <section className="card paste-card">
          <div className="card-kicker">Já recebeu seu link?</div>
          <h2>Comece por aqui</h2>
          <p className="muted">Se o link não abrir sozinho, cole abaixo.</p>
          <div className="paste-row">
            <input
              value={paste} onChange={(e) => { setPaste(e.target.value); setPasteError(null); }}
              placeholder="Cole o link da lição" inputMode="url"
              aria-label="Link da lição"
              onKeyDown={(e) => { if (e.key === 'Enter') openPasted(); }}
            />
            <button type="button" className="btn" onClick={openPasted}>Abrir lição</button>
          </div>
          {pasteError && <p className="caution" role="alert"><InfoIcon size={17} /><span>{pasteError}</span></p>}
          <button
            type="button" className="btn ghost demo-btn"
            onClick={() => { window.location.hash = `/a/${demoPayload}`; }}
          >
            <PlayIcon size={18} /> Ver uma lição de exemplo
          </button>
        </section>

        <section className="card teacher-card">
          <div className="card-kicker">Para professores</div>
          <h2>Monte a próxima aula</h2>
          <p className="muted">Padrão, extensão e velocidade de cada vocalize em um link só.</p>
          <a className="btn secondary" href="#/criar">Montar lição <ArrowRightIcon size={18} /></a>
        </section>
      </section>

      <section className="how">
        <p className="eyebrow">Sem instalar</p>
        <h2>Três passos, uma voz mais livre</h2>
        <ol>
          <li>
            <span className="how-num">01</span>
            <span><strong>O professor prepara.</strong> Ele monta os exercícios, as extensões e as velocidades de cada aluno.</span>
          </li>
          <li>
            <span className="how-num">02</span>
            <span><strong>Você recebe um link.</strong> Sem cadastro, sem instalar nada — abre no navegador do celular.</span>
          </li>
          <li>
            <span className="how-num">03</span>
            <span><strong>Cante junto.</strong> O piano guia o vocalize na sua região, nota a nota.</span>
          </li>
        </ol>
      </section>
    </main>
  );
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));

  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route.name]);

  const isPlayer = route.name === 'player';

  return (
    <div className="app">
      {!isPlayer && (
        <nav className="topbar">
          <a className="brand" href="#/"><MusicMarkIcon size={22} /><span>Canto</span></a>
          <div className="topbar-actions">
            <a href={route.name === 'editor' ? '#/' : '#/criar'}>
              {route.name === 'editor' ? 'Início' : 'Sou professor'}
            </a>
          </div>
        </nav>
      )}
      {isPlayer ? <Player key={route.payload} payload={route.payload} /> : route.name === 'editor' ? <Editor /> : <Home />}
      {route.name === 'home' && (
        <footer className="app-footer muted">Material preparado pelo professor · suas marcas de “já fiz” ficam só neste aparelho</footer>
      )}
    </div>
  );
}
