// A tap that finishes typing (pure: tested in tests/webapp.test.ts).
interface Place {
  closest(selector: string): unknown;
}
const KEEPS = "input, textarea, label, button, a";

/**
 * Has the finger touched the page past the field? The field of a chat moves down as soon as it gets the focus (the
 * navigation gives way to it), so the end of the same tap lands on whatever has come under the finger: what counts is
 * where the tap began, too.
 */
export const pastField = (began: Place | null, ended: Place): boolean => !began?.closest("input, textarea") && !ended.closest(KEEPS);
