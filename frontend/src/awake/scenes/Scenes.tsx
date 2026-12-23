import { useEffect, useState } from 'react';
import { Headset, ScanLine } from 'lucide-react';
import { TOOLS } from '@/site/content';
import { QUESTIONS } from './questions';
import type { SceneInput, Speaker } from './stage';

/** One for each node of the network, from the site's own list. */
const NODE_TOOLS = TOOLS.flat().slice(0, 10);

/** Buttons that ride on the nodes, so pointing, tapping and tabbing all work. */
const AgentsLayer = ({ input }: { input: SceneInput }) => {
  const [node, setNode] = useState<number | null>(null);
  const pick = (next: number | null) => {
    input.node = next;
    setNode(next);
  };
  return (
    <div className="scene-layer" data-scene-layer="agents">
      <ul aria-label="Tools I build with">
        {NODE_TOOLS.map((tool, i) => (
          <li key={tool}>
            <button
              type="button"
              className="scene-node"
              data-node
              data-on={node === i}
              onPointerEnter={(event) => event.pointerType === 'mouse' && pick(i)}
              onPointerLeave={(event) => event.pointerType === 'mouse' && pick(null)}
              onFocus={() => pick(i)}
              onBlur={() => pick(null)}
              onClick={() => pick(i)}
            >
              <span>{tool}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="scene-note">Pick a node to see a tool I build with.</p>
    </div>
  );
};

/** Seconds into the story before the call hands itself over, the first time. */
const HANDOVER_AFTER = 4;

const NOW_SPEAKING = { agent: 'AI agent speaking', nobody: 'The AI agent goes quiet', person: 'A person takes the call' };

const VoiceAction = ({ input, current }: { input: SceneInput; current: boolean }) => {
  const [speaker, setSpeaker] = useState<Speaker>('agent');
  const [untouched, setUntouched] = useState(true);
  const say = (next: Speaker) => {
    input.speaker = next;
    setSpeaker(next);
    setUntouched(false);
  };
  // It plays by itself once, so nobody has to find the button to see it.
  useEffect(() => {
    if (!current || !untouched || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setTimeout(() => {
      input.speaker = 'person';
      setSpeaker('person');
      setUntouched(false);
    }, HANDOVER_AFTER * 1000);
    return () => window.clearTimeout(timer);
  }, [current, untouched, input]);

  return (
    <button type="button" className="site-button site-button-quiet scene-action" onClick={() => say(speaker === 'agent' ? 'person' : 'agent')}>
      <Headset size={18} aria-hidden="true" />
      {speaker === 'agent' ? 'Hand over the call' : 'Back to the AI agent'}
    </button>
  );
};

const VoiceLayer = ({ input }: { input: SceneInput }) => {
  const [now, setNow] = useState<Speaker | 'nobody'>('agent');
  useEffect(() => {
    input.onSpeaker = setNow;
    return () => {
      input.onSpeaker = () => undefined;
    };
  }, [input]);
  return (
    <div className="scene-layer" data-scene-layer="voice">
      <p className="scene-note scene-speaker" data-now={now} role="status">
        {NOW_SPEAKING[now]}
      </p>
    </div>
  );
};

const VisionAction = ({ input }: { input: SceneInput }) => (
  <button
    type="button"
    className="site-button site-button-quiet scene-action"
    onClick={() => {
      input.sweeping = true;
    }}
  >
    <ScanLine size={18} aria-hidden="true" />
    Scan for me
  </button>
);

const VisionLayer = ({ input }: { input: SceneInput }) => {
  const [found, setFound] = useState(false);
  useEffect(() => {
    input.onFound = () => setFound(true);
    return () => {
      input.onFound = () => undefined;
    };
  }, [input]);
  return (
    <div className="scene-layer" data-scene-layer="vision">
      <div className="scene-scanner" data-scanner aria-hidden="true">
        <span />
      </div>
      <p className="scene-note scene-note-left" role="status">
        {found ? 'Crack found.' : 'A crack is hidden here. Scan to find it.'}
      </p>
    </div>
  );
};

const KnowledgeAction = ({ question, onAsk }: AskProps) => (
  <div className="scene-questions scene-action" role="group" aria-labelledby="questions-label">
    <p id="questions-label">Try a question. The data is made up.</p>
    <div className="scene-questions-row">
      {QUESTIONS.map(({ ask }, i) => (
        <button key={ask} type="button" aria-pressed={question === i} onClick={() => onAsk(question === i ? null : i)}>
          {ask}
        </button>
      ))}
    </div>
  </div>
);

const KnowledgeLayer = ({ question }: { question: number | null }) => {
  const asked = question === null ? null : QUESTIONS[question];
  return (
    <div className="scene-layer" data-scene-layer="knowledge">
      <div aria-hidden="true">
        {asked?.stops.map((stop, i) => (
          <span key={`${asked.ask}${i}`} className="scene-stop" data-stop>
            <span>{stop}</span>
          </span>
        ))}
      </div>
      <p className="sr-only" role="status">
        {asked && `Example route: ${asked.stops.join(', then ')}.`}
      </p>
    </div>
  );
};

interface AskProps {
  question: number | null;
  onAsk: (question: number | null) => void;
}

/** The controls that sit beside a story's own button. */
export const SceneActions = ({ id, input, current, ...asking }: { id: string; input: SceneInput; current: boolean } & AskProps) => {
  if (id === 'voice') return <VoiceAction input={input} current={current} />;
  if (id === 'vision') return <VisionAction input={input} />;
  if (id === 'knowledge') return <KnowledgeAction {...asking} />;
  return null;
};

/** What sits over the swarm in a story, positioned by it. */
export const SceneLayer = ({ id, input, question }: { id: string; input: SceneInput; question: number | null }) => {
  if (id === 'agents') return <AgentsLayer input={input} />;
  if (id === 'voice') return <VoiceLayer input={input} />;
  if (id === 'vision') return <VisionLayer input={input} />;
  if (id === 'knowledge') return <KnowledgeLayer question={question} />;
  return null;
};
