import { useEffect, useRef } from 'react';
import './drawings.css';

/**
 * Technical drawings of how the work works. They take their colours from
 * --ink and --ground, and draw themselves as --draw goes from 0 to 1.
 */

const Line = ({ d, className = '' }: { d: string; className?: string }) => (
  <path className={`dw-line ${className}`} d={d} pathLength={1} />
);

const NODES = {
  request: [20, 235, 120, 80, 'Request', ''],
  planner: [215, 220, 140, 110, 'Planner', 'Claude'],
  crm: [440, 30, 250, 86, 'CRM', 'MCP server'],
  docs: [440, 155, 250, 86, 'Documents', 'RAG search'],
  graph: [440, 280, 250, 86, 'Company graph', 'Neo4j'],
  reviewer: [205, 430, 160, 96, 'Reviewer', 'Checks it'],
  answer: [440, 436, 250, 84, 'Answer', 'Sent, and logged'],
} as const;
type NodeId = keyof typeof NODES;

const WIRES = [
  'M140 275H215',
  'M355 250H398V73H440',
  'M355 275H410V198H440',
  'M355 300H398V323H440',
  'M285 330V430',
  'M365 478H440',
];
/** Which wire, which way, and where it arrives. */
const TRIP: Array<[number, 1 | -1, NodeId]> = [
  [0, 1, 'planner'],
  [1, 1, 'crm'],
  [1, -1, 'planner'],
  [2, 1, 'docs'],
  [2, -1, 'planner'],
  [3, 1, 'graph'],
  [3, -1, 'planner'],
  [4, 1, 'reviewer'],
  [5, 1, 'answer'],
];
const SECONDS_PER_HOP = 0.85;

/** One request travelling through an agent: plan, use tools, get checked, answer. */
export const AgentPlan = () => {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = ref.current;
    if (!svg || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const wires = Array.from(svg.querySelectorAll<SVGPathElement>('.dw-line'));
    const dot = svg.querySelector<SVGCircleElement>('.dw-dot');
    let frame = 0;
    let start: number | undefined;
    let lit = '';
    const run = (now: number) => {
      start ??= now;
      const hop = ((now - start) / 1000 / SECONDS_PER_HOP) % (TRIP.length + 1.5);
      const index = Math.min(Math.floor(hop), TRIP.length - 1);
      const t = Math.min(hop - index, 1);
      const eased = t * t * (3 - 2 * t);
      const [wire, way, arrives] = TRIP[index];
      const path = wires[wire];
      const point = path.getPointAtLength(path.getTotalLength() * (way > 0 ? eased : 1 - eased));
      dot?.setAttribute('transform', `translate(${point.x} ${point.y})`);
      const at = t > 0.85 ? arrives : index ? TRIP[index - 1][2] : 'request';
      if (at !== lit) {
        lit = at;
        svg.querySelectorAll('[data-node]').forEach((node) =>
          node.toggleAttribute('data-lit', node.getAttribute('data-node') === at)
        );
      }
      frame = requestAnimationFrame(run);
    };
    const watcher = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting) frame = requestAnimationFrame(run);
    });
    watcher.observe(svg);
    return () => {
      watcher.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <svg
      ref={ref}
      className="dw"
      viewBox="0 0 720 550"
      role="img"
      aria-label="Drawing: a request goes to a planner, which uses three tools, then a reviewer checks the answer before it is sent"
    >
      {WIRES.map((d) => (
        <Line key={d} d={d} />
      ))}
      {Object.entries(NODES).map(([id, [x, y, w, h, title, note]]) => (
        <g key={id} data-node={id}>
          <rect className="dw-box" x={x} y={y} width={w} height={h} />
          <text x={x + w / 2} y={y + h / 2 + (note ? -5 : 9)} textAnchor="middle">
            {title}
          </text>
          {note && (
            <text className="dw-small" x={x + w / 2} y={y + h / 2 + 26} textAnchor="middle">
              {note}
            </text>
          )}
        </g>
      ))}
      <circle className="dw-dot" r={9} transform="translate(140 275)" />
    </svg>
  );
};

const square = 'M-100-100H100V100H-100Z';
/** The parts of the automation platform, top to bottom, with what's etched on each. */
const PLATES = [
  { name: 'Models', note: 'Claude, OpenAI, Groq', etch: 'M-60-60H-10V60H-60ZM10-60H60V-10H10ZM10 10H60V60H10Z' },
  { name: 'Model picker', note: 'Right model for each job', etch: 'M-70 0H-10M-10 0L60-55M-10 0H60M-10 0L60 55' },
  { name: 'Cache', note: 'Cuts repeat costs', etch: 'M-70-35H70M-70 0H70M-70 35H70M-35-70V70M0-70V70M35-70V70' },
  {
    name: 'Tools',
    note: '10+ MCP servers',
    etch: [-72, -36, 0, 36, 72].flatMap((x) => [-34, 34].map((y) => `M${x - 12} ${y - 12}h24v24h-24Z`)).join(''),
  },
  { name: 'Tracing', note: 'Every step in Langfuse', etch: 'M-75 20H-40L-22-45L5 55L25-20L38 20H75' },
];

/** An exploded view: the plates spread apart as the camera arrives. */
export const PlatformStack = () => (
  <svg
    className="dw"
    viewBox="0 0 720 580"
    role="img"
    aria-label="Exploded drawing of the platform in five layers: models, model picker, cache, tools and tracing"
  >
    <path className="dw-line dw-faint" d="M220 70V510" strokeDasharray="6 8" />
    {PLATES.map((plate, i) => ({ ...plate, i, y: 82 + i * 102 }))
      .reverse()
      .map(({ name, note, etch, i, y }) => (
        <g key={name} style={{ transform: `translateY(calc((1 - var(--draw)) * ${(2 - i) * 84}px))` }}>
          <g transform={`matrix(.93 .245 -.93 .245 220 ${y + 14})`}>
            <path className="dw-box" d={square} />
          </g>
          <g transform={`matrix(.93 .245 -.93 .245 220 ${y})`}>
            <path className="dw-box" d={square} />
            <path className="dw-etch" d={etch} />
          </g>
          <g className="dw-fade">
            <path className="dw-thin" d={`M408 ${y}H452`} />
            <circle className="dw-end" cx={408} cy={y} r={4} />
            <text x={464} y={y - 3}>
              {name}
            </text>
            <text className="dw-small" x={464} y={y + 25}>
              {note}
            </text>
          </g>
        </g>
      ))}
    <circle className="dw-dot dw-motion" r={8}>
      <animateMotion dur="4.5s" repeatCount="indefinite" path="M220 82V490V82" />
    </circle>
  </svg>
);

/** Loudness of someone talking, the same on every render. */
const speech = (from: number, to: number, seed: number) =>
  Array.from({ length: Math.floor((to - from) / 11) }, (_, i) => ({
    x: from + i * 11,
    h: 10 + 52 * Math.abs(Math.sin(i * 0.9 + seed) * Math.cos(i * 0.37 + seed * 2)),
  }));

const TRACKS = [
  { name: 'Caller', y: 110, bars: [...speech(150, 280, 1), ...speech(560, 640, 4)] },
  { name: 'AI agent', y: 270, bars: speech(295, 400, 2) },
  { name: 'Person', y: 430, bars: [...speech(478, 550, 3), ...speech(652, 700, 5)] },
];

/** A phone call as a timing diagram, with the moment it changes hands. */
export const CallHandover = () => (
  <svg
    className="dw"
    viewBox="0 0 720 550"
    role="img"
    aria-label="Timing drawing of a phone call: the caller speaks, the AI agent answers, notices they need a person and hands over in under 500 milliseconds"
  >
    {TRACKS.map(({ name, y, bars }) => (
      <g key={name}>
        <Line className="dw-faint" d={`M140 ${y}H708`} />
        <text className="dw-fade" x={0} y={y + 8}>
          {name}
        </text>
        {bars.map(({ x, h }) => (
          <rect
            key={x}
            className="dw-bar"
            x={x}
            y={y - h / 2}
            width={5}
            height={h}
            style={{ animationDelay: `${((x - 140) / 568) * 5 - 5}s` }}
          />
        ))}
      </g>
    ))}
    <Line className="dw-mark" d="M412 270H440V430H470" />
    <circle className="dw-dot" cx={412} cy={270} r={9} />
    <g className="dw-fade">
      <path className="dw-thin" d="M412 288V520M470 448V520M412 508H470M404 516L420 500M462 516L478 500" />
      <text x={398} y={516} textAnchor="end">
        Under 500 ms
      </text>
      <text className="dw-small" x={456} y={350}>
        Needs a person
      </text>
    </g>
  </svg>
);

const CRACK = 'M352 120L338 168L362 204L344 250L372 292L352 334L374 376L362 420';

/** A phone held to a cracked wall, finding the crack on its own. */
export const WallScan = () => (
  <svg
    className="dw"
    viewBox="0 0 720 550"
    role="img"
    aria-label="Drawing: a phone held up to a wall finds a crack and draws a box around it, without a server"
  >
    {/* Bricks */}
    {Array.from({ length: 9 }, (_, row) => (
      <g key={row} className="dw-faint">
        <Line d={`M20 ${30 + row * 58}H700`} />
        {row < 8 && (
          <Line
            d={Array.from({ length: 6 }, (__, i) => `M${20 + (row % 2 ? 60 : 0) + i * 124} ${30 + row * 58}v58`).join('')}
          />
        )}
      </g>
    ))}
    <Line className="dw-heavy" d="M366 32L342 70L352 120" />
    <rect className="dw-box dw-heavy" x={226} y={60} width={250} height={446} rx={34} />
    <path className="dw-thin" d="M320 82H382" />
    <Line className="dw-heavy" d={CRACK} />
    <g className="dw-find">
      <rect className="dw-target" x={302} y={112} width={104} height={316} />
      <rect className="dw-tag" x={302} y={436} width={104} height={40} />
      <text className="dw-tag-text" x={354} y={465} textAnchor="middle">
        Crack
      </text>
    </g>
    <path className="dw-scan" d="M232 110H470" />
    <g className="dw-fade">
      <rect className="dw-label" x={502} y={226} width={210} height={84} />
      <path className="dw-thin" d="M476 268H502" />
      <text x={518} y={260}>
        On the phone
      </text>
      <text className="dw-small" x={518} y={290}>
        No server needed
      </text>
    </g>
  </svg>
);

const at = (radius: number, turn: number): [number, number] => [
  360 + Math.cos(turn * Math.PI * 2) * radius,
  282 + Math.sin(turn * Math.PI * 2) * radius * 0.96,
];
const DEPARTMENTS = 7;
const PEOPLE = Array.from({ length: DEPARTMENTS * 5 }, (_, i) => {
  const department = Math.floor(i / 5);
  const spot = i % 5;
  return {
    department,
    knows: spot === 2 && [0, 2, 3, 5].includes(department),
    point: at(130 + ((spot * 37) % 50), (department + (spot - 2) * 0.17) / DEPARTMENTS - 0.25),
  };
});
const to = ([x, y]: [number, number]) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/** A question answered by walking a graph from a skill to the people who have it. */
export const SkillGraph = () => (
  <svg
    className="dw"
    viewBox="0 0 720 560"
    role="img"
    aria-label="Drawing of a company graph: asking who knows Neo4j lights up the people connected to that skill, and their departments"
  >
    {PEOPLE.map(({ department, knows, point }) => (
      <g key={point.join()}>
        <Line className={knows ? 'dw-mark' : 'dw-faint'} d={`M${to(point)}L${to(at(240, department / DEPARTMENTS - 0.25))}`} />
        {knows && <Line className="dw-mark" d={`M${to(at(0, 0))}L${to(point)}`} />}
      </g>
    ))}
    {PEOPLE.map(({ knows, point: [x, y] }) => (
      <circle key={`${x}${y}`} className={knows ? 'dw-dot dw-pulse' : 'dw-node'} cx={x} cy={y} r={knows ? 12 : 7} />
    ))}
    {Array.from({ length: DEPARTMENTS }, (_, i) => {
      const [x, y] = at(240, i / DEPARTMENTS - 0.25);
      return <rect key={i} className="dw-box" x={x - 19} y={y - 19} width={38} height={38} />;
    })}
    <rect className="dw-tag" x={296} y={256} width={128} height={52} />
    <text className="dw-tag-text" x={360} y={291} textAnchor="middle">
      Neo4j
    </text>
    <g className="dw-fade">
      <text x={0} y={34}>
        Who knows
      </text>
      <text x={0} y={64}>
        Neo4j?
      </text>
      <text className="dw-small" x={392} y={42}>
        Department
      </text>
      <path className="dw-thin" d={`M${to(PEOPLE[12].point)}L604 404H622`} />
      <text className="dw-small" x={632} y={412}>
        Person
      </text>
    </g>
  </svg>
);

/** Any project's parts, wired in the order they're listed. */
export const PartsList = ({ parts }: { parts: string[] }) => (
  <div>
    <h3 className="dw-parts-title">Built with</h3>
    <ul className="dw-parts">
      {parts.map((part) => (
        <li key={part}>{part}</li>
      ))}
    </ul>
  </div>
);

export const DRAWINGS: Record<string, () => JSX.Element> = {
  agents: PlatformStack,
  voice: CallHandover,
  vision: WallScan,
  knowledge: SkillGraph,
};
