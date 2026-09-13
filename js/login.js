(function () {
  const localHosts = new Set(["localhost", "127.0.0.1", ""]);
  const hostedApiBases = {
    "frontend-production-7dd6.up.railway.app": "https://backend-production-2a453.up.railway.app/api/v1",
  };
  const API_BASE = resolveApiBase();
  const accountStore = window.CPSAccountStore;
  const forms = document.querySelectorAll(".login-form");
  const loginPanel = document.querySelector(".login-panel");
  const registerForm = document.querySelector("[data-register-form]");
  const roleSwitch = document.querySelector(".role-switch");
  const roleAluno = document.getElementById("role-aluno");
  const roleProfessor = document.getElementById("role-professor");
  const validation = window.CPSValidation;

  function resolveApiBase() {
    const configuredBase = String(window.CPS_API_BASE || "").trim();

    if (configuredBase) {
      return configuredBase.replace(/\/+$/, "");
    }

    if (localHosts.has(window.location.hostname)) {
      return "http://127.0.0.1:8020/api/v1";
    }

    return hostedApiBases[window.location.hostname] || `${window.location.origin}/api/v1`;
  }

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
        credentials: "include",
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

  async function registerStudent(payload) {
    const normalizedEmail = payload.email.trim().toLowerCase();
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 6000);

    try {
      const response = await fetch(`${API_BASE}/auth/register/`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(Object.assign({}, payload, { email: normalizedEmail })),
        signal: controller.signal,
      });

      if (!response.ok) {
        let message = "Não foi possível criar a conta.";

        try {
          const responsePayload = await response.json();
          message =
            responsePayload.detail ||
            responsePayload.non_field_errors?.join(" ") ||
            Object.values(responsePayload).flat().join(" ") ||
            message;
        } catch (error) {}

        throw new Error(message);
      }

      const responsePayload = await response.json();
      responsePayload.loginEmail = normalizedEmail;
      return responsePayload;
    } catch (error) {
      if (error.name === "AbortError") {
        throw new Error("Tempo esgotado ao criar a conta. Verifique se o servidor esta aberto.");
      }

      if (error instanceof TypeError) {
        throw new Error("Nao foi possivel criar a conta. Verifique se o servidor esta aberto.");
      }

      throw error;
    } finally {
      window.clearTimeout(timeout);
    }
  }

  function saveAuthenticatedSession(payload, email, profile) {
    const sessionEmail = payload.loginEmail || email;
    const savedPreferences = accountStore.getPreferences(sessionEmail);
    const session = {
      apiUser: payload.user,
      isLoggedIn: true,
      profile,
      firstName: savedPreferences.firstName || payload.user.first_name || profile,
      lastName: savedPreferences.lastName || payload.user.last_name || "",
      email: sessionEmail,
      theme: savedPreferences.theme || "light",
      avatarImage: savedPreferences.avatarImage || payload.user.avatar_url || "",
      accessibility: savedPreferences.accessibility || {},
    };

    session.initials = getInitials(
      session.profile,
      session.firstName,
      session.lastName,
    );
    accountStore.saveSession(session);
    return session;
  }

  function openRegister() {
    if (!loginPanel || !registerForm) {
      return;
    }

    if (roleAluno) {
      roleAluno.checked = true;
    }

    loginPanel.dataset.authView = "register";
    registerForm.hidden = false;
    registerForm.setAttribute("aria-hidden", "false");
    if ("inert" in registerForm) {
      registerForm.inert = false;
    }

    roleSwitch && (roleSwitch.hidden = true);
    roleSwitch?.setAttribute("aria-hidden", "true");

    forms.forEach((form) => {
      form.hidden = true;
      form.setAttribute("aria-hidden", "true");
      if ("inert" in form) {
        form.inert = true;
      }
    });

    document.querySelector(".login-shell")?.classList.add("register-open");
    loginPanel.classList.add("register-open");
    registerForm.querySelector("input")?.focus();
  }

  function closeRegister() {
    if (!loginPanel || !registerForm) {
      return;
    }

    loginPanel.dataset.authView = "login";
    loginPanel.classList.remove("register-open");
    document.querySelector(".login-shell")?.classList.remove("register-open");

    roleSwitch && (roleSwitch.hidden = false);
    roleSwitch?.setAttribute("aria-hidden", "false");

    forms.forEach((form) => {
      form.hidden = false;
      form.setAttribute("aria-hidden", "false");
      if ("inert" in form) {
        form.inert = false;
      }
    });

    registerForm.hidden = true;
    registerForm.setAttribute("aria-hidden", "true");
    if ("inert" in registerForm) {
      registerForm.inert = true;
    }
    registerForm.reset();
    setFeedback(registerForm, "", false);

    const activeLoginForm =
      roleProfessor?.checked === true
        ? document.querySelector(".professor-form")
        : document.querySelector(".student-form");
    activeLoginForm?.querySelector("input")?.focus();
  }

  function initPasswordToggles() {
    document.querySelectorAll("[data-password-toggle]").forEach((button) => {
      const control = button.closest(".password-control");
      const input = control?.querySelector("input");
      const icon = button.querySelector("i");

      if (!input || !icon) {
        return;
      }

      button.addEventListener("click", () => {
        const shouldShow = input.type === "password";

        input.type = shouldShow ? "text" : "password";
        icon.classList.toggle("fa-eye", shouldShow);
        icon.classList.toggle("fa-eye-slash", !shouldShow);
        button.setAttribute("aria-label", shouldShow ? "Ocultar senha" : "Mostrar senha");
        button.setAttribute("title", shouldShow ? "Ocultar senha" : "Mostrar senha");
        input.focus();
      });
    });
  }

  forms.forEach((form) => {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      const isProfessor = form.classList.contains("professor-form");
      const expectedRole = isProfessor ? "teacher" : "student";
      const profile = isProfessor ? "Professor" : "Aluno";
      const emailInput = form.querySelector('input[type="email"]');
      const passwordInput = form.querySelector('input[name="senha"]');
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

        saveAuthenticatedSession(payload, email, profile);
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

  document.querySelectorAll("[data-open-register]").forEach((button) => {
    button.addEventListener("click", openRegister);
  });

  document.querySelectorAll("[data-close-register]").forEach((button) => {
    button.addEventListener("click", closeRegister);
  });

  [roleAluno, roleProfessor].forEach((radio) => {
    radio && radio.addEventListener("change", closeRegister);
  });

  initPasswordToggles();

  registerForm &&
    registerForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      const submitButton = registerForm.querySelector(".submit-btn");
      const firstInput = registerForm.querySelector('input[name="first_name"]');
      const lastInput = registerForm.querySelector('input[name="last_name"]');
      const emailInput = registerForm.querySelector('input[name="email"]');
      const passwordInput = registerForm.querySelector('input[name="senha"]');
      const confirmInput = registerForm.querySelector('input[name="confirmar_senha"]');
      let firstName = firstInput ? firstInput.value.trim() : "";
      let lastName = lastInput ? lastInput.value.trim() : "";
      let email = emailInput ? emailInput.value.trim() : "";
      let password = passwordInput ? passwordInput.value : "";
      let passwordConfirm = confirmInput ? confirmInput.value : "";

      try {
        if (validation) {
          firstName = validation.validatePersonName(firstName, {
            fieldName: "nome",
            required: true,
            maxLength: 60,
          });
          lastName = validation.validatePersonName(lastName, {
            fieldName: "sobrenome",
            maxLength: 80,
          });
          email = validation.validateEmail(email);
          password = validation.validatePassword(password);
          passwordConfirm = validation.validatePassword(passwordConfirm, {
            fieldName: "confirmacao de senha",
          });
        }

        if (password.length < 4) {
          throw new Error("A senha deve ter pelo menos 4 caracteres.");
        }

        if (password !== passwordConfirm) {
          throw new Error("As senhas informadas nao conferem.");
        }
      } catch (error) {
        setFeedback(registerForm, error.message || "Revise os dados do cadastro.", true);
        return;
      }

      setFeedback(registerForm, "Criando conta de aluno...", false);
      if (submitButton) {
        submitButton.disabled = true;
      }

      try {
        const payload = await registerStudent({
          first_name: firstName,
          last_name: lastName,
          email,
          password,
          password_confirm: passwordConfirm,
        });

        if (payload.user.role !== "student") {
          throw new Error("A conta criada nao pertence ao perfil Aluno.");
        }

        saveAuthenticatedSession(payload, email, "Aluno");
        setFeedback(registerForm, "Conta criada. Redirecionando...", false);

        const requestedDestination = getRequestedDestination();
        window.setTimeout(() => {
          window.location.href = requestedDestination || "site.html";
        }, 250);
      } catch (error) {
        setFeedback(registerForm, error.message || "Nao foi possivel criar a conta.", true);
      } finally {
        if (submitButton) {
          submitButton.disabled = false;
        }
      }
    });

  applyInitialRole();
})();
