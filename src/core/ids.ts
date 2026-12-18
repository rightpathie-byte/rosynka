// Record ids are text (06-architecture §6): made in code before the insert, so one D1 batch can reference them.

/** New random id for a record. */
export function newId(): string {
  return crypto.randomUUID();
}

/**
 * Deterministic id of a preset item inside one tenant ("<tenantId>:prod:niacinamide").
 * The same id is used while the preset lives in code (demo) and after it is copied to D1, so records made
 * before the copy keep pointing at the right item.
 */
export function presetItemId(tenantId: string, kind: string, key: string): string {
  return `${tenantId}:${kind}:${key}`;
}
