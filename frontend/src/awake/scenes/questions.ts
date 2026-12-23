/**
 * Sample questions for the knowledge graph. They show the kind of route an
 * answer takes, never an answer: the nodes are types, not real people or teams.
 */
export interface Question {
  ask: string;
  /** What each stop on the route is. */
  stops: [string, string, string];
  /** The node the route starts from; these keep clear of the edges. */
  from: number;
}

export const QUESTIONS: Question[] = [
  { ask: 'Who knows Neo4j?', stops: ['Skill: Neo4j', 'Project', 'Person'], from: 10 },
  { ask: 'What can a team do?', stops: ['Department', 'Person', 'Skill'], from: 5 },
  { ask: 'Which department uses Python?', stops: ['Skill: Python', 'Person', 'Department'], from: 9 },
];
