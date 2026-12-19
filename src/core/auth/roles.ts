// Team roles (docs/06-architecture.md §4). Which section needs which role: SECTION_ROLE in shared/constants.ts.
import { SECTION_ROLE, type AdminSection } from "../../../shared/constants";
import type { DemoView, Mode, Role } from "../../../shared/types";
import { fail } from "../http/errors";

/** Telegram ids from a comma-separated setting; anything else in it is ignored. */
export function parseIds(list: string): Set<number> {
  return new Set(
    list
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isSafeInteger(n) && n > 0),
  );
}

/**
 * The role a person acts in; null = a buyer.
 * Demo: the visitor owns the sandbox and looks through the eyes they chose, so a «manager» really has no promo codes.
 * Production: the team list, plus INITIAL_OWNER_IDS (an owner can't lock themselves out).
 */
export function effectiveRole(tenant: { mode: Mode; demoView: DemoView }, member: Role | null, tgId: number, initialOwnerIds: string): Role | null {
  if (tenant.mode === "demo") return member === null || tenant.demoView === "buyer" ? null : tenant.demoView;
  return parseIds(initialOwnerIds).has(tgId) ? "owner" : member;
}

export function canUse(role: Role | null, section: AdminSection): boolean {
  return role === "owner" || (role !== null && SECTION_ROLE[section] === role);
}

/** FORBIDDEN for a buyer, OWNER_ONLY for a manager where only the owner may go. */
export function requireRole(role: Role | null, needed: Role): asserts role is Role {
  if (role === null) fail("FORBIDDEN");
  if (needed === "owner" && role !== "owner") fail("OWNER_ONLY");
}
