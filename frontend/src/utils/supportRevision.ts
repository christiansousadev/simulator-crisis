import type { SupportState } from "../types/support";

// HTTP decisions and socket frames may arrive in either order. A slot restored
// in the same run legitimately moves the clock back with a higher revision.
export function isStaleSupport(current: SupportState | null | undefined, next: SupportState | null | undefined): boolean {
  if (!current || !next || current.run_id !== next.run_id) return false;
  return next.revision < current.revision || (next.revision === current.revision && next.tick < current.tick);
}
