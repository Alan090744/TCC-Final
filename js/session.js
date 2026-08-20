(function (window) {
  const SESSION_KEY = "cpsUserSession";
  const PREFERENCES_KEY = "cpsAccountPreferences";

  function normalizeEmail(email) {
    return (email || "").trim().toLowerCase();
  }

  function readPreferencesByEmail() {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFERENCES_KEY));

      return saved && typeof saved === "object" ? saved : {};
    } catch (error) {
      return {};
    }
  }

  function getPreferences(email) {
    const accountKey = normalizeEmail(email);

    if (!accountKey) {
      return {};
    }

    return readPreferencesByEmail()[accountKey] || {};
  }

  function persistPreferences(session) {
    const accountKey = normalizeEmail(session && session.email);

    if (!accountKey) {
      return false;
    }

    try {
      const preferencesByEmail = readPreferencesByEmail();

      preferencesByEmail[accountKey] = {
        firstName: session.firstName || "",
        lastName: session.lastName || "",
        theme: session.theme === "dark" ? "dark" : "light",
        avatarImage: session.avatarImage || "",
        accessibility: Object.assign({}, session.accessibility || {}),
      };

      localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferencesByEmail));
      return true;
    } catch (error) {
      return false;
    }
  }

  function saveSession(session) {
    try {
      const safeSession = Object.assign({}, session || {});
      delete safeSession.apiToken;
      localStorage.setItem(SESSION_KEY, JSON.stringify(safeSession));
      return persistPreferences(safeSession);
    } catch (error) {
      return false;
    }
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
  }

  window.CPSAccountStore = Object.freeze({
    SESSION_KEY,
    clearSession,
    getPreferences,
    persistPreferences,
    saveSession,
  });
})(window);
