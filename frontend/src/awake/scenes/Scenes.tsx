import { useState } from 'react';
import { TOOLS } from '@/site/content';
import type { SceneInput } from './stage';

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

/** What sits over the swarm in a story, positioned by it. */
export const SceneLayer = ({ id, input }: { id: string; input: SceneInput }) => {
  if (id === 'agents') return <AgentsLayer input={input} />;
  return null;
};
