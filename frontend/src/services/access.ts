import { loadStoredLanguage } from "../i18n/language";

export const hosted = import.meta.env.VITE_HOSTED === "true";
export let session: { account: string; binding: string } | null = null;

export function storageKey(key: string) {
  return session ? key + "." + session.account : key;
}

// Preserve the current identity during a transient outage. A rejected session is definitive.
export async function identify() {
  try {
    const result = await fetch("/auth/session", { cache: "no-store" });
    if (result.status === 401) session = null;
    else if (result.ok) session = await result.json();
    else return false;
    return true;
  } catch {
    return false;
  }
}

export async function signOut() {
  if (!session) return;
  try {
    const response = await fetch("/auth/logout", {
      method: "POST", headers: { "X-Binding": session.binding },
    });
    if (response.ok || response.status === 401) return location.reload();
  } catch { /* keep the game visible so the player can retry */ }
  window.alert(accessText().offline);
}

const copy = {
  en: {
    hint: "Use your invitation key to start your shift.", label: "Access key", enter: "Enter the office",
    exit: "Sign out", invalid: "Check your invitation key and try again.", offline: "Connection lost. Please retry.",
    wait: "Too many attempts. Try again in a minute.",
  },
  "pt-BR": {
    hint: "Use a chave do convite para iniciar seu plantão.", label: "Chave de acesso", enter: "Entrar no escritório",
    exit: "Sair", invalid: "Confira a chave do convite e tente de novo.", offline: "Sem conexão. Tente de novo.",
    wait: "Muitas tentativas. Aguarde um minuto.",
  },
  es: {
    hint: "Usa la clave de tu invitación para iniciar el turno.", label: "Clave de acceso", enter: "Entrar en la oficina",
    exit: "Cerrar sesión", invalid: "Revisa tu clave y vuelve a intentarlo.", offline: "Sin conexión. Inténtalo de nuevo.",
    wait: "Demasiados intentos. Espera un minuto.",
  },
};

export const accessText = () => copy[loadStoredLanguage()];
