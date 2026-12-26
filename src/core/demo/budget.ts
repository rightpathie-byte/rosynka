// How much of D1's 100 000 written rows a day one visitor and one day of new visitors may use (06-architecture §5).

/** New sandboxes a day. DM-06: a full visit writes about 270 rows, a copy of the catalog and its removal 400–900 more. */
export const MAX_SANDBOXES_PER_DAY = 200;

/** One visitor's changes per demo day: 300 ordinary ones, or 30 dear ones (a reset, the first copy of a section). */
export const MAX_DEMO_CHANGES = 300;
export const CHANGE_COST = { ordinary: 1, heavy: 10 } as const;
/** Photos one visitor may put into the demo's channel a day. */
export const MAX_DEMO_UPLOADS = 20;
