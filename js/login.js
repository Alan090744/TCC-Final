(function () {
  const localHosts = new Set(["localhost", "127.0.0.1", ""]);
  const API_BASE =
    window.CPS_API_BASE ||
    (localHosts.has(window.location.hostname)
      ? "http://127.0.0.1:8020/api/v1"
      : `${window.location.origin}/api/v1`);
  const accountStore = window.CPSAccountStore;
  const forms = document.querySelectorAll(".login-form");
  const roleAluno = document.getElementById("role-aluno");
  const roleProfessor = document.getElementById("role-professor");
  const validation = window.CPSValidation;

  function getRequestedDestination() {
    const next = new URLSearchParams(window.location.search).get("next");

    if (!next || !/^[a-z0-9-]+\.html(?:[?#][^\s]*)?$/i.test(next)) {
      return null;
    }

    if (/^login\.html/i.test(next)) {
      return null;
    }

    return next;
  }

  function applyInitialRole() {
    const params = new URLSearchParams(window.location.search);
    const perfil = (params.get("perfil") || "").toLowerCase();

    if (perfil === "professor" && roleProfessor) {
      roleProfessor.checked = true;
      return;
    }

    if (perfil === "aluno" && roleAluno) {
      roleAluno.checked = true;
    }
  }

  function getInitials(profile, firstName, lastName) {
    const first = (firstName || profile || "Aluno").trim().charAt(0);
    const second = (lastName || "").trim().charAt(0);

    if (second) {
      return (first + second).toUpperCase();
    }

    if (profile === "Professor") {
      return "PR";
    }

    return "AL";
  }

  function setFeedback(form, message, isError) {
    const feedback = form.querySelector(".login-feedback");

    if (!feedback) {
      return;
    }

    feedback.textContent = message;
    feedback.classList.toggle("is-error", Boolean(isError));
  }

  async function login(email, password) {
    const normalizedEmail = email.trim().toLowerCase();

    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 6000);

    try {
      const response = await fetch(`${API_BASE}/auth/login/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email: normalizedEmail, password }),
        signal: controller.signal,
      });

      if (!response.ok) {
        let message = "E-mail ou senha invalidos.";

        try {
          const payload = await response.json();
          message =
            payload.detail ||
            payload.non_field_errors?.join(" ") ||
            Object.values(payload).flat().join(" ") ||
            message;
        } catch (error) {}

        throw new Error(message);
      }

      const payload = await response.json();
      payload.loginEmail = normalizedEmail;
      return payload;
    } catch (error) {
      if (error.name === "AbortError") {
        throw new Error("Tempo esgotado ao validar o login. Verifique se o servidor esta aberto.");
      }

      if (error instanceof TypeError) {
        throw new Error("Nao foi possivel validar o login. Verifique se o servidor esta aberto.");
      }

      throw error;
    } finally {
      window.clearTimeout(timeout);
    }
  }

  forms.forEach((form) => {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      const isProfessor = form.classList.contains("professor-form");
      const expectedRole = isProfessor ? "teacher" : "student";
      const profile = isProfessor ? "Professor" : "Aluno";
      const emailInput = form.querySelector('input[type="email"]');
      const passwordInput = form.querySelector('input[type="password"]');
      const submitButton = form.querySelector(".submit-btn");
      let email = emailInput ? emailInput.value.trim() : "";
      let password = passwordInput ? passwordInput.value : "";

      try {
        if (validation) {
          email = validation.validateEmail(email);
          password = validation.validatePassword(password);
        }
      } catch (error) {
        setFeedback(form, error.message || "Revise os dados informados.", true);
        return;
      }

      setFeedback(form, "Validando acesso...", false);
      if (submitButton) {
        submitButton.disabled = true;
      }

      try {
        const payload = await login(email, password);

        if (payload.user.role !== expectedRole) {
          throw new Error(`Esta conta nao pertence ao perfil ${profile}.`);
        }

        const sessionEmail = payload.loginEmail || email;
        const savedPreferences = accountStore.getPreferences(sessionEmail);
        const session = {
          apiToken: payload.token,
          apiUser: payload.user,
          isLoggedIn: true,
          profile,
          firstName: savedPreferences.firstName || payload.user.first_name || profile,
          lastName: savedPreferences.lastName || payload.user.last_name || "",
          email: sessionEmail,
          theme: savedPreferences.theme || "light",
          avatarImage: savedPreferences.avatarImage || payload.user.avatar_url || "",
        };

        session.initials = getInitials(
          session.profile,
          session.firstName,
          session.lastName,
        );
        accountStore.saveSession(session);
        setFeedback(form, "Acesso autorizado. Redirecionando...", false);

        const requestedDestination = getRequestedDestination();
        window.setTimeout(() => {
          window.location.href = isProfessor
            ? "professor.html"
            : requestedDestination || form.getAttribute("action") || "site.html";
        }, 250);
      } catch (error) {
        setFeedback(form, error.message || "Nao foi possivel entrar.", true);
      } finally {
        if (submitButton) {
          submitButton.disabled = false;
        }
      }
    });
  });

  applyInitialRole();
})();
