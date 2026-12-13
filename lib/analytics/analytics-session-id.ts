/** sessionStorage key for the browser analytics session (E1 / M9). */
export const ANALYTICS_SESSION_ID_KEY = "analytics_session_id";

/** Read or create the analytics session id (client only). */
export function getAnalyticsSessionId(): string {
  if (typeof window === "undefined") return "";
  try {
    let sessionId = sessionStorage.getItem(ANALYTICS_SESSION_ID_KEY);
    if (!sessionId) {
      sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      sessionStorage.setItem(ANALYTICS_SESSION_ID_KEY, sessionId);
    }
    return sessionId;
  } catch {
    return "";
  }
}
