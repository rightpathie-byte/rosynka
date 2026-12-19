// How much of D1's 100 000 written rows a day one visitor and one day of new visitors may use (06-architecture §5).

/** New sandboxes a day. Measured again in stage 11 (DM-06). */
export const MAX_SANDBOXES_PER_DAY = 400;

/** One visitor's changes per demo day: 300 ordinary ones, or 30 dear ones (a reset, the first copy of a section). */
export const MAX_DEMO_CHANGES = 300;
export const CHANGE_COST = { ordinary: 1, heavy: 10 } as const;
