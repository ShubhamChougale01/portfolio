import { useCallback, useEffect, useRef, useState } from 'react';
import { useThemeColor } from '@/site/use-theme-color';
import { Volume2, VolumeX } from 'lucide-react';
import AIChatbot from '@/components/AIChatbot';
import portrait from '@/assets/Profile.webp';
import { chooseSound, setMood, useSound, whoosh } from '@/lib/soundtrack';
import LetterForm from '@/site/LetterForm';
import ProjectSheet from '@/site/ProjectSheet';
import WorkIndex from '@/site/WorkIndex';
import { LINKS, PATH, PROJECTS, STORIES, TOOLS, type Project } from '@/site/content';
import { DRAWINGS } from '@/site/drawings';
import { useSiteSound } from '@/site/use-site-sound';
import Halftone from './Halftone';
import '@/site/site.css';
import './frontpage.css';

/** The same stories as the main site, led by their result. */
const HEADLINES: Record<string, string> = {
  agents: 'AI agents now run over 100 automations a day',
  voice: 'AI on the phone learns when to fetch a person',
  vision: 'Phone app finds wall cracks with no signal',
  knowledge: 'Ask who knows what, and a whole company answers',
};

const TODAY = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full' }).format(new Date());
const external = { target: '_blank', rel: 'noopener noreferrer' };

const FrontPageHome = () => {
  const [project, setProject] = useState<Project | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const soundOn = useSound();
  useSiteSound(false);

  const closeProject = useCallback(() => setProject(null), []);
  const openByTitle = (title: string) =>
    setProject(PROJECTS.find((p) => p.title === title) ?? null);

  useThemeColor('#ffffff');

  useEffect(() => {
    setMood({ open: 800, melody: 0.1, pulse: 0 });
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView({ behavior: 'instant' });
  }, []);

  // Each story is drawn as it is first seen, with the rustle of a turned page.
  useEffect(() => {
    const watcher = new IntersectionObserver(
      (entries) =>
        entries.forEach(({ isIntersecting, target }) => {
          if (!isIntersecting) return;
          target.setAttribute('data-printed', '');
          watcher.unobserve(target);
          whoosh(0.35);
        }),
      { threshold: 0.3 }
    );
    rootRef.current?.querySelectorAll('.fp-story').forEach((story) => watcher.observe(story));
    return () => watcher.disconnect();
  }, []);

  return (
    <div ref={rootRef} className="site fp">
      <header className="fp-mast">
        <h1>Shubham Chougale</h1>
        <div className="fp-dateline">
          <span>{TODAY}</span>
          <nav aria-label="Main">
            <a href="#work">Work</a>
            <a href="#path">Path</a>
            <a href="#contact">Contact</a>
            <button
              type="button"
              data-sound
              aria-label="Sound"
              aria-pressed={soundOn}
              title={soundOn ? 'Turn sound off' : 'Turn sound on'}
              onClick={() => chooseSound(!soundOn)}
            >
              {soundOn ? <Volume2 size={20} aria-hidden="true" /> : <VolumeX size={20} aria-hidden="true" />}
            </button>
          </nav>
        </div>
      </header>

      <main>
        <section id="home" className="fp-lead">
          <div>
            <h2>AI platform lifts accuracy from 78% to 92%</h2>
            <p className="fp-first">
              The AI engineer behind it builds agents, MCP servers and voice systems for companies that need them to
              work every day. The gain was in data extraction, for a confidential enterprise client.
            </p>
            <p className="fp-actions">
              <a className="site-button" href="#agents">Read the stories</a>
              <a className="fp-link" href={LINKS.resume} {...external}>Read my resume</a>
            </p>
          </div>
          <figure>
            <Halftone src={portrait} alt="Portrait of Shubham Chougale" />
            <figcaption>Shubham Chougale, AI engineer.</figcaption>
          </figure>
          <dl>
            <div><dd>10+</dd><dt>MCP servers built</dt></div>
            <div><dd>10,000+</dd><dt>concurrent users served</dt></div>
            <div><dd>99.2%</dd><dt>uptime</dt></div>
          </dl>
        </section>

        <div className="fp-stories">
          {STORIES.map((story) => {
            const Drawing = DRAWINGS[story.id];
            return (
              <article key={story.id} id={story.id} className="fp-story">
                <h2>{HEADLINES[story.id]}</h2>
                <div className="fp-figure">
                  <Drawing />
                </div>
                <div className="fp-text">
                  <p className="fp-first">{story.body}</p>
                  <dl>
                    {story.facts.map((fact) => (
                      <div key={fact.label}>
                        <dd>{fact.value}</dd>
                        <dt>{fact.label}</dt>
                      </div>
                    ))}
                  </dl>
                  <button type="button" className="fp-link" onClick={() => openByTitle(story.project)}>
                    {story.cta}
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        <section id="work" className="fp-work">
          <h2>All {PROJECTS.length} projects</h2>
          <WorkIndex onOpen={setProject} />
        </section>

        <section id="path" className="fp-path">
          <h2>Three years, three leaps</h2>
          <ol>
            {PATH.map((step) => (
              <li key={step.when}>
                <span>{step.when}</span>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </li>
            ))}
          </ol>
          <p className="fp-tools">
            <b>Tools of the trade:</b> {TOOLS.flat().join(', ')}.{' '}
            <a className="fp-link" href="/v1#skills">See every skill and certificate</a>
          </p>
        </section>

        <section id="contact" className="fp-contact">
          <div>
            <h2>Letters to the engineer</h2>
            <p>Got an AI problem worth solving? I’m open to freelance, contract and full-time work.</p>
          </div>
          <LetterForm />
        </section>
      </main>

      <footer className="fp-foot">
        <a href={LINKS.email}>Email</a>
        <a href={LINKS.github} {...external}>GitHub</a>
        <a href={LINKS.linkedin} {...external}>LinkedIn</a>
        <a href={LINKS.resume} {...external}>Resume</a>
        <a href="/v1">Classic portfolio</a>
      </footer>

      <div className="site-chat">
        <AIChatbot />
      </div>
      {project && <ProjectSheet project={project} onClose={closeProject} />}
    </div>
  );
};

export default FrontPageHome;
