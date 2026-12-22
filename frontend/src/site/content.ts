import rawProjects from '@/data/projects.json';

export interface Project {
  title: string;
  description: string;
  details: string;
  category: string;
  tech: string[];
  imageKey?: string;
  github?: string;
  repos?: Array<{ label: string; url: string }>;
  client?: string;
  featured?: boolean;
}

/** Client and featured work leads; the rest keeps its order. */
export const PROJECTS = [...(rawProjects as Project[])].sort(
  (a, b) => Number(b.featured ?? false) - Number(a.featured ?? false)
);

const FILES = import.meta.glob<string>('../assets/project/*.webp', {
  eager: true,
  import: 'default',
  query: '?url',
});

/** Only the image keys whose file name isn't simply the key itself. */
const IMAGE_FILES: Record<string, string> = {
  portfolio: 'Portfolio',
  vizismart: 'ViziSmart',
  tcs: 'TCS-Virtual-Internship',
  pneumonia: 'CNN',
  buenosaires: 'buenos_aires',
  claimverification: 'claim-verification',
  commercesupport: 'commerce-support-agent',
  agentharness: 'agent-harness',
  orgknowledgehub: 'org-knowledge-hub',
  engineeros: 'engineer-os',
  bigquerymcp: 'bigquery-mcp',
  ragpipeline: 'rag-pipeline',
  genaibot: 'genai-bot',
  voiceassistant: 'voice-assistant',
  claudecodehooks: 'claude-code-hooks',
  claudeskills: 'claude-skills',
};

export function projectImage({ imageKey }: Project): string | undefined {
  if (!imageKey) return undefined;
  return FILES[`../assets/project/${IMAGE_FILES[imageKey] ?? imageKey}.webp`];
}

/** "#" is the data file's way of saying the code is private. */
export function projectLinks({ github, repos }: Project) {
  if (repos?.length) return repos.map((r) => ({ label: `${r.label} code`, url: r.url }));
  return github && github !== '#' ? [{ label: 'View the code', url: github }] : [];
}

export interface Story {
  id: string;
  title: string;
  body: string;
  facts: Array<{ value: string; label: string }>;
  project: string;
  cta: string;
}

export const STORIES: Story[] = [
  {
    id: 'agents',
    title: 'Give the model hands.',
    body: 'A model on its own can only talk. I build the MCP servers and multi-agent workflows that let it do the job. For one enterprise client, that runs automations every day.',
    facts: [
      { value: '100+', label: 'automations a day' },
      { value: '10+', label: 'custom MCP servers' },
      { value: '78→92%', label: 'extraction accuracy' },
    ],
    project: 'AI Workflow Automation Platform',
    cta: 'Open the platform',
  },
  {
    id: 'voice',
    title: 'Answer before the silence gets awkward.',
    body: 'On CloudBuilders’ voice platform, I built the moment an AI agent realises a caller needs a person, and hands the call over live.',
    facts: [
      { value: '<500ms', label: 'voice pipelines, under real call load' },
    ],
    project: 'Intelligent Call Routing for AI Voice Platform',
    cta: 'Open call routing',
  },
  {
    id: 'vision',
    title: 'See the crack before it spreads.',
    body: 'Point a phone at a wall and it finds structural cracks and water damage. The model runs entirely on the device, so it needs no server and no signal.',
    facts: [
      { value: '92%', label: 'accuracy' },
      { value: '30 fps', label: 'in real time' },
      { value: '<200ms', label: 'per inference' },
    ],
    project: 'Property Defect Detection (iOS)',
    cta: 'Open defect detection',
  },
  {
    id: 'knowledge',
    title: 'Ask the company anything.',
    body: 'Facts are only useful with their connections intact. I model them as graphs in Neo4j, so a plain-English question about who knows what comes back with a real answer.',
    facts: [
      { value: '155', label: 'people mapped' },
      { value: '7', label: 'departments' },
      { value: '62', label: 'skills' },
    ],
    project: 'Org Knowledge Hub',
    cta: 'Open Org Knowledge Hub',
  },
];

export const PATH = [
  {
    when: 'First',
    title: 'Computer science and data science',
    body: 'An MCA in Data Science, machine learning, and the engineering habits everything later leans on.',
  },
  {
    when: 'Then',
    title: 'Machines that see and speak',
    body: 'Defect detection and voice assistants for property management at 64-Squares, then real-time call routing at CloudBuilders Technologies.',
  },
  {
    when: 'Now',
    title: 'Claude-native agents',
    body: 'MCP servers, multi-agent workflows, RAG and knowledge graphs for enterprise platforms at Coditas.',
  },
];

export const TOOLS = [
  ['Claude API', 'MCP / FastMCP', 'LangGraph', 'LangChain', 'CrewAI', 'RAG', 'Groq', 'Neo4j'],
  ['Python', 'PostgreSQL', 'FastAPI', 'Django', 'YOLOv8', 'ElevenLabs', 'Deepgram', 'Pipecat', 'AWS', 'Docker'],
];

export const NEEDS = ['an AI product', 'an AI agent', 'an MCP integration', 'a RAG system', 'a voice AI', 'an automation', 'something else'];

export const LINKS = {
  github: 'https://github.com/ShubhamChougale01',
  linkedin: 'https://www.linkedin.com/in/shubham-chougale/',
  email: 'mailto:shubham.chougale001@gmail.com',
  resume: '/Shubham_AI.pdf',
};
