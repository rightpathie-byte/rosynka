/** Current time. Tests replace `clock.now` to run at a fixed moment. */
export const clock = { now: (): number => Date.now() };
