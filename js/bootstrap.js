(function () {
  const SESSION_KEY = "cpsUserSession";
  const currentScript = document.currentScript;
  const requiredRole = currentScript?.dataset.requiredRole || "";
  const loginProfile = currentScript?.dataset.loginProfile || "aluno";
  const redirectTarget = currentScript?.dataset.redirectTarget || "";
  const redirectReason = currentScript?.dataset.redirectReason || "";

  function readSession() {
    try {
      const session = JSON.parse(localStorage.getItem(SESSION_KEY));

      if (!session || session.isLoggedIn !== true) {
        return null;
      }

      if (session.apiToken) {
        delete session.apiToken;
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      }

      return session;
    } catch (error) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
  }

  function currentPage() {
    return window.location.pathname.split("/").pop() || "site.html";
  }

  function redirectToLogin() {
    const requestedPage = `${currentPage()}${window.location.search}${window.location.hash}`;
    const params = new URLSearchParams({
      perfil: loginProfile,
      next: requestedPage,
    });

    if (redirectReason) {
      params.set("reason", redirectReason);
    }

    window.location.replace(`login.html?${params.toString()}`);
  }

  function applyBodyTheme() {
    if (document.documentElement.classList.contains("account-theme-dark")) {
      document.body.classList.add("account-theme-dark");
    }
  }

  const session = readSession();

  if (session?.theme === "dark") {
    document.documentElement.classList.add("account-theme-dark");
  }

  if (requiredRole) {
    if (!session) {
      redirectToLogin();
      return;
    }

    if (requiredRole === "teacher" && session.profile !== "Professor") {
      window.location.replace(redirectTarget || "site.html");
      return;
    }

    if (requiredRole === "student" && session.profile === "Professor") {
      window.location.replace(redirectTarget || "professor.html");
      return;
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applyBodyTheme, { once: true });
  } else {
    applyBodyTheme();
  }
})();
