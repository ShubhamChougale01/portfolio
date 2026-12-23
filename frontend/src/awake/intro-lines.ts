/**
 * What the particles spell before the page opens. Each inner list is one
 * message, broken into rows; phones need shorter rows. Every claim here also
 * appears in the site's own content.
 */
export const NAME = 'Shubham Chougale';

/** Roughly how long the lines take to tell, in seconds; the music opens up over it. */
export const TELLING = 9;

interface Message {
  wide: string[];
  narrow: string[];
}

export const NAME_ROWS: Message = { wide: [NAME], narrow: ['Shubham', 'Chougale'] };

export const MESSAGES: Message[] = [
  { wide: ['What do you keep', 'doing by hand?'], narrow: ['What do', 'you keep', 'doing', 'by hand?'] },
  {
    wide: ['I automated a client’s work.', 'It runs 100+ times a day.'],
    narrow: ['I automated', 'a client’s work.', 'It runs 100+', 'times a day.'],
  },
  { wide: ['Let’s build yours.'], narrow: ['Let’s', 'build yours.'] },
];
