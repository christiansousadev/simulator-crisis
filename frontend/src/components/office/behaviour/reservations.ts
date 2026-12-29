// RESERVATION SERVICE: one holder per seat, standing spot, shared object (espresso machine, ping-pong
// table) or interaction slot. Claims are all-or-nothing, carry a priority (an incident responder can
// take a rack stand from a technician) and are released when a task ends or is interrupted.
// The ambient wanderers in the breakroom (WanderingEmployee) use the same book for the shared
// objects, so a scripted wanderer and a living-office person never use the machine at once.

interface Hold {
  owner: string;
  priority: number;
}

export const spotKey = (nodeId: string) => `spot:${nodeId}`;
export const objectKey = (name: string) => `object:${name}`;

export const OBJECT = {
  espresso: objectKey("breakroom-espresso"),
  pingpong: objectKey("breakroom-pingpong"),
  breakroomSofa: objectKey("breakroom-sofa"),
} as const;

export class ReservationBook {
  private holds = new Map<string, Hold>();
  private listeners = new Set<() => void>();

  holder(key: string): string | undefined {
    return this.holds.get(key)?.owner;
  }

  isFree(key: string, owner?: string): boolean {
    const hold = this.holds.get(key);
    return !hold || hold.owner === owner;
  }

  claim(key: string, owner: string, priority = 0): boolean {
    return this.claimAll([key], owner, priority);
  }

  // ALL OR NOTHING: either every key is free (or already ours) and becomes ours, or nothing changes
  claimAll(keys: readonly string[], owner: string, priority = 0): boolean {
    for (const key of keys) if (!this.isFree(key, owner)) return false;
    for (const key of keys) this.holds.set(key, { owner, priority });
    if (keys.length) this.emit();
    return true;
  }

  // TAKE A KEY FROM A LOWER-PRIORITY HOLDER; returns who lost it (null if it was free or ours)
  preempt(key: string, owner: string, priority: number): string | null | false {
    const hold = this.holds.get(key);
    if (hold && hold.owner !== owner && hold.priority >= priority) return false;
    const evicted = hold && hold.owner !== owner ? hold.owner : null;
    this.holds.set(key, { owner, priority });
    this.emit();
    return evicted;
  }

  release(key: string, owner: string): void {
    if (this.holds.get(key)?.owner !== owner) return;
    this.holds.delete(key);
    this.emit();
  }

  releaseAll(owner: string): string[] {
    const freed: string[] = [];
    for (const [key, hold] of this.holds) if (hold.owner === owner) freed.push(key);
    for (const key of freed) this.holds.delete(key);
    if (freed.length) this.emit();
    return freed;
  }

  heldBy(owner: string): string[] {
    const keys: string[] = [];
    for (const [key, hold] of this.holds) if (hold.owner === owner) keys.push(key);
    return keys;
  }

  entries(): Array<[string, string]> {
    return [...this.holds].map(([key, hold]) => [key, hold.owner]);
  }

  clear(): void {
    this.holds.clear();
    this.emit();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    this.listeners.forEach((l) => l());
  }
}

// the app-wide book (the living office and the breakroom wanderers share it)
export const officeReservations = new ReservationBook();
