/**
 * What the particles spell before the page opens. Each inner list is one
 * message, broken into rows; phones need shorter rows. Every claim here also
 * appears in the site's own content.
 */
export const NAME = 'Shubham Chougale';

/** Roughly how long the lines take to tell, in seconds; the music opens up over it. */
export const TELLING = 8.2;

interface Message {
  wide: string[];
  narrow: string[];
}

export const NAME_ROWS: Message = { wide: [NAME], narrow: ['Shubham', 'Chougale'] };

export const MESSAGES: Message[] = [
  { wide: ['I build AI agents', 'that do real work.'], narrow: ['I build', 'AI agents', 'that do', 'real work.'] },
  { wide: ['100+ automations a day', 'for one client.'], narrow: ['100+', 'automations', 'a day for', 'one client.'] },
  { wide: ['I can build yours.'], narrow: ['I can', 'build yours.'] },
];
