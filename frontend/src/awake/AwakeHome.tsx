import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, Play, Square, Volume2, VolumeX } from 'lucide-react';
import AIChatbot from '@/components/AIChatbot';
import { glideTone, setMood, setSound, useSound, whoosh, type Mood } from '@/lib/soundtrack';
import LetterForm from '@/site/LetterForm';
import ProjectSheet from '@/site/ProjectSheet';
import WorkIndex from '@/site/WorkIndex';
import { LINKS, PATH, PROJECTS, STORIES, TOOLS, type Project } from '@/site/content';
import { markSeen, shouldShowIntro } from '@/site/intro-seen';
import { useSiteSound } from '@/site/use-site-sound';
import { useThemeColor } from '@/site/use-theme-color';
import { useTour } from '@/site/use-tour';
import { CHAPTERS } from './chapters';
import Cursor from './Cursor';
import Decode from './Decode';
import Entry from './Entry';
import { chooseAndRemember, rememberedSound } from './sound-choice';
import { TELLING } from './intro-lines';
import { readJourney } from './journey';
import { SceneActions, SceneLayer } from './scenes/Scenes';
import { createSceneInput } from './scenes/stage';
import type { SwarmInput } from './swarm';
import '@/site/site.css';
import '@/signal/signal.css';
import './awake.css';

/** Heard through a wall, until the intro lets it in. */
const BEHIND_THE_DOOR: Mood = { open: 900, melody: 0.12, pulse: 0 };

const external = { target: '_blank', rel: 'noopener noreferrer' };

const AwakeHome = () => {
  const [showIntro, setShowIntro] = useState(shouldShowIntro);
  const [chapter, setChapter] = useState(0);
  const [project, setProject] = useState<Project | null>(null);

  const [playing, setPlaying] = useState(false);
  const [question, setQuestion] = useState<number | null>(null);
  /** The swarm couldn't start, so nothing can be told in particles. */
  const [plain, setPlain] = useState(false);
  // Sound is on unless they turned it off on an earlier visit. It still waits for
  // a click: Enter, or the first one anywhere if there was no intro.
  const [soundWanted] = useState(() => rememberedSound() !== false);

  const { touring, start: startTour } = useTour(0.95); // Where the flight is over and the words have settled.
  const soundOn = useSound();

  const contentRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const swarm = useRef<SwarmInput>({
    progress: 0,
    intro: showIntro
      ? {
          phase: 'waiting',
          onReveal: () => {
            markSeen();
            setShowIntro(false);
          },
        }
      : null,
    headline: null,
    scene: createSceneInput(),
    root: () => contentRef.current,
    heroTop: () => {
      const top = document.querySelector('.sig-hero h1')?.getBoundingClientRect().top;
      return top === undefined ? window.innerHeight : top + window.scrollY;
    },
  });

  /** The swarm runs the intro and says when to show the page. Without it, show the page now. */
  const leaveEntry = useCallback(
    (phase: 'playing' | 'skipping') => {
      const { intro } = swarm.current;
      if (!intro) return;
      intro.phase = phase;
      setPlaying(true);
      if (plain) intro.onReveal();
    },
    [plain]
  );
  const enter = useCallback(() => {
    setMood(BEHIND_THE_DOOR);
    if (soundWanted) setSound(true);
    glideTone(CHAPTERS[0].mood.open, TELLING);
    leaveEntry('playing');
  }, [leaveEntry, soundWanted]);
  const skip = useCallback(
    (clicked: boolean) => {
      if (clicked && soundWanted) setSound(true);
      leaveEntry('skipping');
    },
    [leaveEntry, soundWanted]
  );
  const closeProject = useCallback(() => setProject(null), []);
  const openByTitle = (title: string) =>
    setProject(PROJECTS.find((p) => p.title === title) ?? null);

  useEffect(() => {
    contentRef.current?.toggleAttribute('inert', showIntro);
  }, [showIntro]);

  // The page mounts after its code loads, so honour /#work style links by hand.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView({ behavior: 'instant' });
  }, []);

  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const copies = document.querySelectorAll<HTMLElement>('.sig-story-copy');
    const update = () => {
      const { progress, shown } = readJourney(still);
      swarm.current.progress = progress;
      setChapter(Math.round(progress));
      copies.forEach((copy, i) => {
        copy.style.opacity = shown[i] < 1 ? shown[i].toFixed(3) : '';
        copy.toggleAttribute('data-away', shown[i] < 0.5);
        // The first time each headline is properly in view, the swarm writes it.
        const heading = copy.querySelector('h2');
        if (heading && !heading.dataset.written && contentRef.current?.dataset.swarm && shown[i] > 0.5) {
          const { bottom } = heading.getBoundingClientRect();
          if (bottom > 0 && bottom < window.innerHeight * 0.95) swarm.current.headline = heading;
        }
      });
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  // three.js arrives after the words do, and the page stands without it.
  useEffect(() => {
    let cancelled = false;
    let dispose: (() => void) | undefined;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const font = Promise.race([
      document.fonts?.load("900 100px Anybody", 'hi.'),
      new Promise((resolve) => window.setTimeout(resolve, 1500)),
    ]).catch(() => undefined);
    Promise.all([import('./swarm'), font])
      .then(([{ createSwarm }]) => {
        if (cancelled || !canvasRef.current) return;
        dispose = createSwarm(canvasRef.current, swarm.current, still);
        // From here headlines stay hidden until written, so only with a swarm to write them.
        if (!still && contentRef.current) contentRef.current.dataset.swarm = 'on';
        if (contentRef.current) contentRef.current.dataset.scenes = 'on';
        window.dispatchEvent(new Event('resize'));
      })
      .catch((error) => {
        console.warn('Running without the particle swarm.', error);
        if (!cancelled) setPlain(true);
      });
    return () => {
      cancelled = true;
      dispose?.();
    };
  }, []);

  // Music: muffled behind the intro, then arranged for whichever chapter is showing.
  const heard = useRef(chapter);
  useEffect(() => {
    if (showIntro) return;
    setMood(CHAPTERS[chapter].mood);
    // Forwards passes from left to right, and back the other way.
    if (heard.current !== chapter) whoosh(0.45, chapter > heard.current ? 1 : -1);
    heard.current = chapter;
  }, [chapter, showIntro]);

  useSiteSound(true, soundWanted ? 'click' : false, 'texture');

  const ask = (next: number | null) => {
    swarm.current.scene.question = next;
    setQuestion(next);
  };

  /** Tabbing to words that have faded should bring their story back. */
  const followFocus = (event: React.FocusEvent) => {
    if (event.target.matches(':focus-visible') && event.target.closest('[data-away]')) {
      event.target.closest('section')?.scrollIntoView({ behavior: 'instant' });
    }
  };

  const { ground, ink, accent } = CHAPTERS[chapter];
  useThemeColor(ground);
  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--ground', ground);
    root.setProperty('--ink', ink);
    root.setProperty('--accent-ink', accent);
  }, [ground, ink, accent]);

  return (
    <>
      <Cursor accent={accent} />
      {showIntro && (
        <Entry playing={playing} plain={plain} onEnter={enter} onSkip={skip} />
      )}

      <div ref={contentRef} className="site sig awake" data-intro={showIntro} onFocus={followFocus}>
        <canvas ref={canvasRef} className="sig-canvas" aria-hidden="true" />

        <header className="sig-bar" data-home={chapter === 0}>
          <a href="#home">Shubham Chougale</a>
          <nav aria-label="Main">
            {touring ? (
              // No handler needed: any press anywhere ends the tour.
              <button type="button" className="sig-stop">
                <Square size={13} fill="currentColor" aria-hidden="true" />
                Stop tour
              </button>
            ) : (
              <>
                <a href="#work">Work</a>
                <a href="#path">Path</a>
                <a href="#contact">Contact</a>
              </>
            )}
            <button
              type="button"
              data-sound
              className="sig-sound"
              aria-label="Sound"
              aria-pressed={soundOn}
              title={soundOn ? 'Turn sound off' : 'Turn sound on'}
              onClick={() => chooseAndRemember(!soundOn)}
            >
              {soundOn ? <Volume2 size={20} aria-hidden="true" /> : <VolumeX size={20} aria-hidden="true" />}
            </button>
          </nav>
        </header>

        <main>
          <section id="home" className="sig-hero">
            <h1>Shubham Chougale</h1>
            <p>I build AI systems that survive production, not demos that survive a screen-share.</p>
            <div className="sig-actions">
              <a className="site-button" href="#agents">
                See how
                <ArrowDown size={18} aria-hidden="true" />
              </a>
              <button type="button" className="site-button site-button-quiet sig-tour" onClick={startTour}>
                <Play size={16} fill="currentColor" aria-hidden="true" />
                Play the tour
              </button>
              <a className="sig-link" href={LINKS.resume} {...external}>
                Read my resume
              </a>
            </div>
          </section>

          {STORIES.map((story) => (
            <section key={story.id} id={story.id} className="sig-story">
              <div className="sig-story-pin">
                <div className="sig-story-copy">
                  <h2>{story.title}</h2>
                  <p>{story.body}</p>
                  <dl>
                    {story.facts.map((fact) => (
                      <div key={fact.label}>
                        <dd>{fact.value}</dd>
                        <dt><Decode text={fact.label} /></dt>
                      </div>
                    ))}
                  </dl>
                  <div className="scene-actions">
                    <button type="button" className="site-button" onClick={() => openByTitle(story.project)}>
                      {story.cta}
                    </button>
                    <SceneActions
                      id={story.id}
                      input={swarm.current.scene}
                      current={CHAPTERS[chapter].id === story.id}
                      question={question}
                      onAsk={ask}
                    />
                  </div>
                </div>
              </div>
              <SceneLayer id={story.id} input={swarm.current.scene} question={question} />
            </section>
          ))}

          <section id="work" className="sig-work">
            <h2>{PROJECTS.length} things I’ve built.</h2>
            <WorkIndex onOpen={setProject} />
          </section>

          <section id="path" className="sig-path">
            <h2>Three years, three leaps.</h2>
            <ol>
              {PATH.map((step) => (
                <li key={step.when}>
                  <span><Decode text={step.when} /></span>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </li>
              ))}
            </ol>
            <div className="sig-tools">
              {TOOLS.map((row) => (
                <div key={row[0]} className="sig-marquee">
                  <ul>
                    {row.map((tool) => (
                      <li key={tool}>{tool}</li>
                    ))}
                  </ul>
                  <ul aria-hidden="true">
                    {row.map((tool) => (
                      <li key={tool}>{tool}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <a className="sig-link" href="/v1#skills">
              See every skill and certificate
            </a>
          </section>

          <section id="contact" className="sig-contact">
            <div>
              <h2>Got an AI problem worth solving?</h2>
              <p className="sig-open">I’m open to freelance, contract and full-time work.</p>
              <LetterForm />
            </div>
            <footer>
              <a href={LINKS.email}>Email</a>
              <a href={LINKS.github} {...external}>GitHub</a>
              <a href={LINKS.linkedin} {...external}>LinkedIn</a>
              <a href={LINKS.resume} {...external}>Resume</a>
              <a href="/v1">Classic portfolio</a>
            </footer>
          </section>
        </main>

        <div className="site-chat">
          <AIChatbot />
        </div>
        {project && <ProjectSheet project={project} onClose={closeProject} />}
      </div>
    </>
  );
};

export default AwakeHome;
