/**
 * Sample questions for the knowledge graph. They show the kind of route an
 * answer takes, never an answer: the nodes are types, not real people or teams.
 */
export interface Question {
  ask: string;
  /** What each stop on the route is. */
  stops: [string, string, string];
  /** The node the route starts from; any in the graph will do. */
  from: number;
}

export const QUESTIONS: Question[] = [
  { ask: 'Who knows Neo4j?', stops: ['Skill: Neo4j', 'Project', 'Person'], from: 6 },
  { ask: 'Which department uses Python?', stops: ['Skill: Python', 'Person', 'Department'], from: 12 },
  { ask: 'What can this team do?', stops: ['Department', 'Person', 'Skill'], from: 22 },
];
