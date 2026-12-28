// How the words of a chat move: a soft spring that follows the place where they have to be.
export interface Motion {
  at: number;
  speed: number;
}

/** The softness, per second: the words are in their place about a third of a second after the last line. */
const PULL = 15;
/** A longer pause between two frames is a hitch: the words go on from where they were, without a leap. */
const MAX_FRAME_MS = 32;

/**
 * The next frame. The speed changes little by little, also when the place itself moves on (the answer has got another
 * line), and the words never pass it.
 */
export function rise({ at, speed }: Motion, to: number, ms: number): Motion {
  const t = Math.min(MAX_FRAME_MS, Math.max(0, ms)) / 1000;
  const away = at - to;
  const change = (speed + PULL * away) * t;
  const fade = Math.exp(-PULL * t);
  return { at: to + (away + change) * fade, speed: (speed - PULL * change) * fade };
}

export const arrived = ({ at, speed }: Motion, to: number): boolean => Math.abs(at - to) < 0.5 && Math.abs(speed) < 15;
