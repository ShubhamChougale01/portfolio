import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, Play, Square, Volume2, VolumeX } from 'lucide-react';
import AIChatbot from '@/components/AIChatbot';
import SignalIntro, { shouldShowIntro } from '@/components/SignalIntro';
import { chooseSound, setMood, useSound, whoosh, type Mood } from '@/lib/soundtrack';
import LetterForm from '@/site/LetterForm';
import ProjectSheet from '@/site/ProjectSheet';
import WorkIndex from '@/site/WorkIndex';
import { LINKS, PATH, PROJECTS, STORIES, TOOLS, type Project } from '@/site/content';
import { AgentPlan, DRAWINGS, PartsList } from '@/site/drawings';
import { useSiteSound } from '@/site/use-site-sound';
import { useThemeColor } from '@/site/use-theme-color';
import { useTour } from '@/site/use-tour';
import { createDepth } from './depth';
import '@/site/site.css';
import './blueprint.css';

/** How the music is arranged for each section, in page order. */
const MOODS: Record<string, Mood> = {
  home: { open: 1100, melody: 0.2, pulse: 0 },
  agents: { open: 2400, melody: 0.5, pulse: 0.55 },
  voice: { open: 1700, melody: 0.32, pulse: 0.8 },
  vision: { open: 1300, melody: 0.16, pulse: 0.2 },
  knowledge: { open: 2800, melody: 0.6, pulse: 0.3 },
  work: { open: 1900, melody: 0.36, pulse: 0.65 },
  path: { open: 3400, melody: 0.62, pulse: 0.9 },
  contact: { open: 1000, melody: 0.24, pulse: 0 },
};
const SECTIONS = Object.keys(MOODS);
/** Halfway down the menu bar, in pixels: it changes colour as the white sheet passes. */
const BAR_MIDDLE = 34;

const external = { target: '_blank', rel: 'noopener noreferrer' };

const BlueprintHome = () => {
  const [showIntro, setShowIntro] = useState(shouldShowIntro);
  const [entered, setEntered] = useState(!showIntro);
  const [section, setSection] = useState('home');
  const [onPaper, setOnPaper] = useState(false);
  const [project, setProject] = useState<Project | null>(null);

  const { touring, start: startTour } = useTour(0);
  const soundOn = useSound();
  useSiteSound();

  const contentRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const enter = useCallback(() => setEntered(true), []);
  const closeIntro = useCallback(() => setShowIntro(false), []);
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
    if (!contentRef.current || !canvasRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    return createDepth(contentRef.current, canvasRef.current);
  }, []);

  useEffect(() => {
    const top = (id: string) => document.getElementById(id)?.getBoundingClientRect().top ?? Infinity;
    const update = () => {
      setSection(SECTIONS.filter((id) => top(id) < window.innerHeight / 2).pop() ?? 'home');
      setOnPaper(top('work') < BAR_MIDDLE && top('path') > BAR_MIDDLE);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  // Music: muffled behind the intro, then arranged for whichever section is showing.
  const heard = useRef(section);
  useEffect(() => {
    if (!entered) return;
    setMood(MOODS[section]);
    if (heard.current !== section) whoosh(0.6);
    heard.current = section;
  }, [section, entered]);

  useThemeColor(onPaper ? '#ffffff' : '#1546c8');

  /** Tabbing to something the camera hasn't reached yet should take the camera there. */
  const followFocus = (event: React.FocusEvent) => {
    const scene = event.target.closest<HTMLElement>('[data-scene][data-live="false"]');
    if (scene && event.target.matches(':focus-visible')) {
      (scene.querySelector('.bp-stop') ?? scene).scrollIntoView({ behavior: 'instant' });
    }
  };

  return (
    <>
      {showIntro && <SignalIntro tone="blueprint" onEnter={enter} onDone={closeIntro} />}

      <div ref={contentRef} className="site bp" data-entered={entered} onFocus={followFocus}>
        <canvas ref={canvasRef} className="bp-field" aria-hidden="true" />

        <header className="bp-bar" data-on-paper={onPaper}>
          <a href="#home">Shubham Chougale</a>
          <nav aria-label="Main">
            {touring ? (
              // No handler needed: any press anywhere ends the tour.
              <button type="button" className="bp-stop-tour">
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
              className="bp-sound"
              aria-label="Sound"
              aria-pressed={soundOn}
              title={soundOn ? 'Turn sound off' : 'Turn sound on'}
              onClick={() => chooseSound(!soundOn)}
            >
              {soundOn ? <Volume2 size={20} aria-hidden="true" /> : <VolumeX size={20} aria-hidden="true" />}
            </button>
          </nav>
        </header>

        <main>
          <section id="home" className="bp-scene bp-hero" data-scene>
            <div className="bp-pane">
              <div className="bp-copy" data-layer="0">
                <h1>I build AI agents that do real work.</h1>
                <p>Shubham Chougale, AI engineer. Agents, MCP servers and voice systems running in production.</p>
                <dl>
                  <div><dd>10+</dd><dt>MCP servers</dt></div>
                  <div><dd>10,000+</dd><dt>concurrent users</dt></div>
                  <div><dd>99.2%</dd><dt>uptime</dt></div>
                </dl>
                <div className="bp-actions">
                  <a className="site-button" href="#agents">
                    See how
                    <ArrowDown size={18} aria-hidden="true" />
                  </a>
                  <button type="button" className="site-button site-button-quiet bp-tour" onClick={startTour}>
                    <Play size={16} fill="currentColor" aria-hidden="true" />
                    Play the tour
                  </button>
                  <a className="bp-link" href={LINKS.resume} {...external}>
                    Read my resume
                  </a>
                </div>
              </div>
              <div className="bp-drawing" data-layer="0.25">
                <AgentPlan />
              </div>
            </div>
          </section>

          {STORIES.map((story) => {
            const Drawing = DRAWINGS[story.id];
            return (
              <section key={story.id} id={`scene-${story.id}`} className="bp-scene" data-scene>
                {/* Where links and the tour stop: with the scene in focus. */}
                <span id={story.id} className="bp-stop" />
                <div className="bp-pane">
                  <div className="bp-copy" data-layer="0">
                    <h2>{story.title}</h2>
                    <p>{story.body}</p>
                    <dl>
                      {story.facts.map((fact) => (
                        <div key={fact.label}>
                          <dd>{fact.value}</dd>
                          <dt>{fact.label}</dt>
                        </div>
                      ))}
                    </dl>
                    <button type="button" className="site-button" onClick={() => openByTitle(story.project)}>
                      {story.cta}
                    </button>
                  </div>
                  <div className="bp-drawing" data-layer="0.25">
                    <Drawing />
                  </div>
                </div>
              </section>
            );
          })}

          <section id="work" className="bp-work">
            <h2 data-focus>{PROJECTS.length} things I’ve built.</h2>
            <div data-focus>
              <WorkIndex onOpen={setProject} />
            </div>
          </section>

          <section id="path" className="bp-path">
            <h2 data-focus>Three years, three leaps.</h2>
            <ol>
              {PATH.map((step) => (
                <li key={step.when} data-focus>
                  <span>{step.when}</span>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </li>
              ))}
            </ol>
            <div className="bp-tools" data-focus>
              <h3>What I build with</h3>
              <ul>
                {TOOLS.flat().map((tool) => (
                  <li key={tool}>{tool}</li>
                ))}
              </ul>
              <a className="bp-link" href="/v1#skills">
                See every skill and certificate
              </a>
            </div>
          </section>

          <section id="contact" className="bp-contact">
            <div>
              <h2 data-focus>Got an AI problem worth solving?</h2>
              <p data-focus>I’m open to freelance, contract and full-time work.</p>
            </div>
            <div data-focus>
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
        {project && (
          <ProjectSheet project={project} onClose={closeProject} tech={<PartsList parts={project.tech} />} />
        )}
      </div>
    </>
  );
};

export default BlueprintHome;
