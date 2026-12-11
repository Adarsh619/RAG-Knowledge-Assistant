export type ThemePreference = "light" | "dark" | "system";
export const THEME_KEY = "groundwork.theme";
export function parseTheme(value: string | null): ThemePreference {
  return value === "light" || value === "dark" ? value : "system";
}
export function resolveTheme(theme: ThemePreference, systemDark: boolean) {
  return theme === "system" ? (systemDark ? "dark" : "light") : theme;
}
/** A saved Light/Dark choice applies only inside the signed-in app; sign-in, sign-up and
 * terms pages always follow the device. Keep in sync with the pre-paint script in app/layout.tsx. */
export function savedThemeApplies(pathname: string) {
  return pathname === "/" || /^\/(chat|documents|account|settings)(\/|$)/.test(pathname);
}
export function documentChatHref(id: string) {
  return `/chat?document=${encodeURIComponent(id)}&mode=documents`;
}
export function parseDocumentScope(value: string | null) {
  return value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? value : "";
}

export const CHAT_MODE_KEY = "groundwork.chat-mode";
export function parseChatMode(value: unknown): import("../../types/chat.ts").ChatMode {
  return value === "auto" || value === "general" ? value : "documents";
}
