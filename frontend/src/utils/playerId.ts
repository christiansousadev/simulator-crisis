import { session } from "../services/access";

// The hosted default profile follows the account across browsers.

const PLAYER_ID_STORAGE_KEY = "incidentzero.player_id";

function generateId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `player-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

// GET THE PERSISTED PLAYER ID, GENERATING AND STORING A NEW ONE ON FIRST RUN
export function getOrCreatePlayerId(): string {
  if (session) return session.account;
  try {
    const existing = localStorage.getItem(PLAYER_ID_STORAGE_KEY);
    if (existing) return existing;
    const created = generateId();
    localStorage.setItem(PLAYER_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return "local-player";
  }
}

const PROFILES = "incidentzero.companies";
export interface Company { id: string; name: string }

export function companies(): Company[] {
  const id = getOrCreatePlayerId();
  if (session) return [{ id, name: session.account }];
  let rows: Company[] = [];
  try {
    const parsed = JSON.parse(localStorage.getItem(PROFILES) ?? "[]");
    if (Array.isArray(parsed)) rows = parsed.filter((row) => typeof row?.name === "string" &&
      typeof row?.id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(row.id));
  } catch { /* A browser with blocked storage still has a default profile. */ }
  return rows.some((row) => row.id === id) ? rows : [{ id, name: "IncidentZero Corp." }, ...rows];
}

export function selectCompany(items: Company[], id: string) {
  if (!items.some((row) => row.id === id)) return false;
  try {
    localStorage.setItem(PROFILES, JSON.stringify(items));
    localStorage.setItem(PLAYER_ID_STORAGE_KEY, id);
    return true;
  } catch { return false; }
}

export function addCompany(name: string): Company | null {
  const items = companies();
  const clean = name.trim().slice(0, 32);
  if (!clean || items.some((row) => row.name.toLowerCase() === clean.toLowerCase())) return null;
  const company = { name: clean, id: generateId() };
  return selectCompany([...items, company], company.id) ? company : null;
}
