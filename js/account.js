(function () {
  const accountStore = window.CPSAccountStore;
  const validation = window.CPSValidation;
  const STORAGE_KEY = accountStore.SESSION_KEY;
  const DEFAULT_SESSION = {
    profile: "Aluno",
    firstName: "Aluno",
    lastName: "",
    email: "aluno.cps@etec.sp.gov.br",
    initials: "AL",
    theme: "light",
    avatarImage: "",
    accessibility: {
      highContrast: false,
      textScale: 0,
      readableFont: false,
      reducedMotion: false,
    },
  };
  const TEXT_SCALE_OPTIONS = [0, 10, 20, 30, 40, 50];
  const AVATAR_CANVAS_SIZE = 192;
  const localHosts = new Set(["localhost", "127.0.0.1", ""]);
  const hostedApiBases = {
    "frontend-production-7dd6.up.railway.app": "https://backend-production-2a453.up.railway.app/api/v1",
  };
  const API_BASE = resolveApiBase();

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

  function isTeacherPage() {
    return /\/professor(?:-(?:avaliar|suporte))?\.html$/i.test(
      window.location.pathname,
    );
  }

  function readSession() {
    const rawSession = localStorage.getItem(STORAGE_KEY);

    if (!rawSession) {
      return null;
    }

    try {
      const stored = JSON.parse(rawSession);

      if (!stored || stored.isLoggedIn !== true) {
        localStorage.removeItem(STORAGE_KEY);
        return null;
      }

      if (stored.apiToken) {
        delete stored.apiToken;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
      }

      const session = Object.assign({}, DEFAULT_SESSION, stored || {});
      session.accessibility = normalizeAccessibility(stored.accessibility);
      return session;
    } catch (error) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
  }

  function writeSession(session) {
    return accountStore.saveSession(session);
  }

  function normalizeAccessibility(accessibility) {
    const stored = accessibility || {};
    const normalized = Object.assign({}, DEFAULT_SESSION.accessibility, stored);
    const parsedScale = Number(normalized.textScale);

    if (TEXT_SCALE_OPTIONS.includes(parsedScale)) {
      normalized.textScale = parsedScale;
    } else {
      normalized.textScale = stored.largeText === true ? 10 : 0;
    }

    normalized.highContrast = Boolean(normalized.highContrast);
    normalized.readableFont = Boolean(normalized.readableFont);
    normalized.reducedMotion = Boolean(normalized.reducedMotion);
    return normalized;
  }

  function revokeSessionToken() {
    fetch(`${API_BASE}/auth/logout/`, {
      method: "POST",
      credentials: "include",
      keepalive: true,
    }).catch(() => {});
  }

  function getDisplayName(session) {
    const fullName = [session.firstName, session.lastName]
      .filter(Boolean)
      .join(" ")
      .trim();
    return fullName || session.profile || "Aluno";
  }

  function getInitials(session) {
    const first = (session.firstName || session.profile || "Aluno")
      .trim()
      .charAt(0);
    const second = (session.lastName || "").trim().charAt(0);

    if (first && second) {
      return (first + second).toUpperCase();
    }

    if (session.profile === "Professor") {
      return "PR";
    }

    return "AL";
  }

  function setText(root, selector, text) {
    root.querySelectorAll(selector).forEach((element) => {
      element.textContent = text;
    });
  }

  function validateProfileName(value, options) {
    if (validation && validation.validatePersonName) {
      return validation.validatePersonName(value, options);
    }

    return (value || "").trim();
  }

  function setAvatarPhoto(widget, session) {
    const photo = session.avatarImage || "";

    widget.querySelectorAll("[data-avatar-preview]").forEach((element) => {
      const initials = element.querySelectorAll("[data-account-initials]");

      if (photo) {
        element.style.setProperty(
          "background-image",
          `url("${photo}")`,
          "important",
        );
        element.style.setProperty("background-size", "cover", "important");
        element.style.setProperty(
          "background-position",
          "center",
          "important",
        );
        element.classList.add("has-photo");
        initials.forEach((initial) => {
          initial.hidden = true;
        });
        return;
      }

      element.style.removeProperty("background-image");
      element.style.removeProperty("background-size");
      element.style.removeProperty("background-position");
      element.classList.remove("has-photo");
      initials.forEach((initial) => {
        initial.hidden = false;
      });
    });
  }

  function applySession(widget, session) {
    const initials = getInitials(session);
    const name = getDisplayName(session);
    const email = session.email || DEFAULT_SESSION.email;

    setText(widget, "[data-account-initials]", initials);
    setText(widget, "[data-account-name]", name);
    setText(widget, "[data-account-email]", email);
    setAvatarPhoto(widget, session);

    const firstInput = widget.querySelector("[data-profile-first]");
    const lastInput = widget.querySelector("[data-profile-last]");

    if (firstInput) {
      firstInput.value = session.firstName || "";
    }

    if (lastInput) {
      lastInput.value = session.lastName || "";
    }

    widget.querySelectorAll("[data-theme]").forEach((button) => {
      button.classList.toggle("active", button.dataset.theme === session.theme);
    });

    const isDarkTheme = session.theme === "dark";
    document.body.classList.toggle("account-theme-dark", isDarkTheme);
    document.documentElement.classList.toggle("account-theme-dark", isDarkTheme);

    const accessibility = normalizeAccessibility(session.accessibility);
    const textScale = accessibility.textScale;
    const hasTextScale = textScale > 0;
    const accessibilityClasses = {
      "cps-a11y-high-contrast": accessibility.highContrast,
      "cps-a11y-readable-font": accessibility.readableFont,
      "cps-a11y-reduced-motion": accessibility.reducedMotion,
      "cps-a11y-text-scaled": hasTextScale,
    };

    document.body.classList.remove("cps-a11y-large-text");
    document.documentElement.classList.remove("cps-a11y-large-text");
    document.documentElement.style.fontSize = hasTextScale
      ? `${100 + textScale}%`
      : "";

    Object.entries(accessibilityClasses).forEach(([className, enabled]) => {
      document.body.classList.toggle(className, Boolean(enabled));
      document.documentElement.classList.toggle(className, Boolean(enabled));
    });

    const textScaleSelect = widget.querySelector("[data-a11y-text-scale]");
    if (textScaleSelect) {
      textScaleSelect.value = String(textScale);
    }

    widget.querySelectorAll("[data-a11y]").forEach((button) => {
      const key = button.dataset.a11y;
      const enabled = Boolean(accessibility[key]);
      button.classList.toggle("active", enabled);
      button.setAttribute("aria-pressed", enabled ? "true" : "false");

      if (key === "reducedMotion") {
        button.setAttribute(
          "aria-label",
          enabled ? "Animações desativadas" : "Desativar animações",
        );
      }
    });
  }

  function setView(widget, viewName) {
    widget.querySelectorAll(".account-view").forEach((view) => {
      view.classList.toggle("active", view.dataset.view === viewName);
    });
  }

  function buildWidget(session) {
    const hero = document.querySelector(".hero");
    const teacherTop = document.querySelector(".teacher-top");
    const widget = document.createElement("aside");
    widget.className = "account-widget";
    widget.setAttribute("aria-label", "Menu do usuario");

    if (hero) {
      widget.classList.add("hero-account");
    } else if (teacherTop) {
      widget.classList.add("teacher-offset");
    }

    widget.innerHTML = `
      <button class="account-avatar-button" type="button" aria-label="Abrir menu do usuario" aria-expanded="false" data-avatar-preview>
        <span data-account-initials>AL</span>
      </button>

      <div class="account-panel">
        <section class="account-view active" data-view="menu">
          <div class="account-summary">
            <span class="account-avatar-large" data-avatar-preview>
              <span data-account-initials>AL</span>
            </span>
            <div>
              <h2 data-account-name>Aluno</h2>
              <p data-account-email>aluno.cps@etec.sp.gov.br</p>
            </div>
          </div>

          <div class="account-menu">
            <a href="login.html" data-switch-account><i class="fa-solid fa-user-plus"></i> Trocar de conta</a>
            <button type="button" data-open-settings><i class="fa-solid fa-gear"></i> Configurações</button>
            <a href="login.html" data-logout><i class="fa-solid fa-arrow-right-from-bracket"></i> Sair</a>
          </div>
        </section>

        <section class="account-view" data-view="settings">
          <div class="account-panel-head">
            <button class="account-back" type="button" data-back-menu aria-label="Voltar"><i class="fa-solid fa-chevron-left"></i></button>
            <h2>Configurações</h2>
          </div>

          <div class="account-settings">
            <button class="settings-row account-menu-link" type="button" data-open-profile>
              <i class="fa-regular fa-circle-user"></i>
              <span>Perfil do usuário</span>
            </button>

            <div class="theme-title"><i class="fa-solid fa-palette"></i> Tema</div>
            <div class="theme-options">
              <button class="theme-option active" type="button" data-theme="light">
                <i class="fa-regular fa-sun"></i>
                Claro
              </button>
              <button class="theme-option" type="button" data-theme="dark">
                <i class="fa-regular fa-moon"></i>
                Escuro
              </button>
            </div>

            <div class="accessibility-title"><i class="fa-solid fa-universal-access"></i> Acessibilidade</div>
            <div class="accessibility-options">
              <label class="accessibility-scale-control">
                <span><i class="fa-solid fa-text-height"></i> Texto maior</span>
                <select data-a11y-text-scale aria-label="Escolher aumento do texto">
                  <option value="0">Normal</option>
                  <option value="10">+10%</option>
                  <option value="20">+20%</option>
                  <option value="30">+30%</option>
                  <option value="40">+40%</option>
                  <option value="50">+50%</option>
                </select>
              </label>
              <button class="accessibility-option" type="button" data-a11y="highContrast" aria-pressed="false">
                <i class="fa-solid fa-circle-half-stroke"></i>
                Alto contraste
              </button>
              <button class="accessibility-option" type="button" data-a11y="reducedMotion" aria-pressed="false">
                <i class="fa-solid fa-ban"></i>
                Animações
              </button>
              <button class="accessibility-option" type="button" data-a11y="readableFont" aria-pressed="false">
                <i class="fa-solid fa-font"></i>
                Fonte simples
              </button>
            </div>
          </div>
        </section>

        <section class="account-view" data-view="profile">
          <div class="account-panel-head">
            <button class="account-back" type="button" data-back-settings aria-label="Voltar"><i class="fa-solid fa-chevron-left"></i></button>
            <h2>Perfil do usuário</h2>
          </div>

          <form class="account-profile-form">
            <div class="profile-avatar-wrap">
              <button class="profile-avatar-button" type="button" data-change-photo aria-label="Alterar foto do perfil">
                <span class="profile-avatar" data-avatar-preview>
                  <span data-account-initials>AL</span>
                </span>
                <span class="profile-camera"><i class="fa-solid fa-camera"></i></span>
              </button>
              <input class="avatar-file-input" type="file" accept="image/*" data-photo-input hidden>
            </div>

            <label>
              Nome
              <input type="text" maxlength="60" placeholder="Seu nome" data-profile-first>
            </label>

            <label>
              Sobrenome
              <input type="text" maxlength="80" placeholder="Seu sobrenome" data-profile-last>
            </label>

            <p class="account-feedback" data-profile-feedback role="status" aria-live="polite"></p>
            <button class="account-save" type="submit"><i class="fa-solid fa-check"></i> Salvar alterações</button>
          </form>
        </section>
      </div>

      <div class="photo-editor" data-photo-editor hidden>
        <section class="photo-editor-card" role="dialog" aria-modal="true" aria-label="Enquadrar foto">
          <div class="photo-editor-head">
            <h2>Enquadrar foto</h2>
            <button class="photo-icon-button" type="button" data-photo-cancel aria-label="Fechar">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>

          <div class="crop-stage" data-crop-stage>
            <img src="" alt="" data-crop-image draggable="false">
            <span class="crop-ring" aria-hidden="true"></span>
          </div>

          <label class="photo-zoom">
            <span>Zoom</span>
            <input type="range" min="1" max="3" step="0.01" value="1" data-photo-zoom>
          </label>

          <div class="photo-actions">
            <button class="photo-secondary" type="button" data-photo-cancel>Cancelar</button>
            <button class="photo-primary" type="button" data-photo-save>Usar foto</button>
          </div>
        </section>
      </div>
    `;

    const photoEditor = widget.querySelector("[data-photo-editor]");

    (hero || document.body).appendChild(widget);
    document.body.appendChild(photoEditor);

    return { widget, photoEditor };
  }

  function init() {
    let session = readSession();
    const teacherPage = isTeacherPage();

    document.querySelectorAll("[data-logout]").forEach((link) => {
      link.addEventListener("click", () => {
        revokeSessionToken();
        localStorage.removeItem(STORAGE_KEY);
      });
    });

    if (!session) {
      if (teacherPage) {
        window.location.replace("login.html?perfil=professor");
        return;
      }

      document.body.classList.remove(
        "account-theme-dark",
        "account-authenticated",
      );
      document.documentElement.classList.remove("account-theme-dark");
      return;
    }

    writeSession(session);

    if (teacherPage && session.profile !== "Professor") {
      window.location.replace("site.html");
      return;
    }

    document.body.classList.add("account-authenticated");

    const { widget, photoEditor } = buildWidget(session);
    applySession(widget, session);

    const avatarButton = widget.querySelector(".account-avatar-button");

    avatarButton.addEventListener("click", () => {
      const isOpen = widget.classList.toggle("open");
      avatarButton.setAttribute("aria-expanded", String(isOpen));
      if (isOpen) {
        setView(widget, "menu");
      }
    });

    document.addEventListener("click", (event) => {
      if (!widget.contains(event.target)) {
        widget.classList.remove("open");
        avatarButton.setAttribute("aria-expanded", "false");
      }
    });

    widget
      .querySelector("[data-open-settings]")
      .addEventListener("click", () => setView(widget, "settings"));
    widget
      .querySelector("[data-open-profile]")
      .addEventListener("click", () => setView(widget, "profile"));
    widget
      .querySelector("[data-back-menu]")
      .addEventListener("click", () => setView(widget, "menu"));
    widget
      .querySelector("[data-back-settings]")
      .addEventListener("click", () => setView(widget, "settings"));

    const photoInput = widget.querySelector("[data-photo-input]");
    const changePhotoButton = widget.querySelector("[data-change-photo]");
    const cropStage = photoEditor.querySelector("[data-crop-stage]");
    const cropImage = photoEditor.querySelector("[data-crop-image]");
    const zoomInput = photoEditor.querySelector("[data-photo-zoom]");
    const photoState = {
      baseScale: 1,
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
      dragging: false,
      startX: 0,
      startY: 0,
      startOffsetX: 0,
      startOffsetY: 0,
    };

    function showProfileFeedback(message, isError) {
      const feedback = widget.querySelector("[data-profile-feedback]");

      if (!feedback) {
        return;
      }

      feedback.textContent = message;
      feedback.classList.toggle("is-error", Boolean(isError));
    }

    function clamp(value, min, max) {
      return Math.min(Math.max(value, min), max);
    }

    function clampPhotoOffset(stageRect, scale) {
      const scaledWidth = cropImage.naturalWidth * scale;
      const scaledHeight = cropImage.naturalHeight * scale;
      const maxX = Math.max(0, (scaledWidth - stageRect.width) / 2);
      const maxY = Math.max(0, (scaledHeight - stageRect.height) / 2);

      photoState.offsetX = clamp(photoState.offsetX, -maxX, maxX);
      photoState.offsetY = clamp(photoState.offsetY, -maxY, maxY);
    }

    function renderCropImage() {
      if (!cropImage.naturalWidth || photoEditor.hidden) {
        return;
      }

      const stageRect = cropStage.getBoundingClientRect();

      if (!stageRect.width || !stageRect.height) {
        return;
      }

      const scale = photoState.baseScale * photoState.zoom;
      const scaledWidth = cropImage.naturalWidth * scale;
      const scaledHeight = cropImage.naturalHeight * scale;

      clampPhotoOffset(stageRect, scale);

      cropImage.style.width = `${scaledWidth}px`;
      cropImage.style.height = `${scaledHeight}px`;
      cropImage.style.left = `${(stageRect.width - scaledWidth) / 2 + photoState.offsetX}px`;
      cropImage.style.top = `${(stageRect.height - scaledHeight) / 2 + photoState.offsetY}px`;
    }

    function prepareCropImage() {
      const stageRect = cropStage.getBoundingClientRect();

      if (!stageRect.width || !stageRect.height) {
        return;
      }

      photoState.baseScale = Math.max(
        stageRect.width / cropImage.naturalWidth,
        stageRect.height / cropImage.naturalHeight,
      );
      photoState.zoom = 1;
      photoState.offsetX = 0;
      photoState.offsetY = 0;
      zoomInput.value = "1";
      renderCropImage();
    }

    function openPhotoEditor(file) {
      try {
        if (validation && validation.validateImageFile) {
          file = validation.validateImageFile(file, { required: true });
        }
      } catch (error) {
        photoInput.value = "";
        showProfileFeedback(error.message || "Escolha uma imagem valida para o perfil.", true);
        return;
      }

      if (!file || (file.type && !file.type.startsWith("image/"))) {
        photoInput.value = "";
        showProfileFeedback("Escolha uma imagem válida para o perfil.", true);
        return;
      }

      const reader = new FileReader();

      reader.addEventListener("load", () => {
        showProfileFeedback("", false);
        photoEditor.hidden = false;
        cropImage.addEventListener("load", prepareCropImage, { once: true });
        cropImage.src = reader.result;
      });

      reader.addEventListener("error", () => {
        photoInput.value = "";
        showProfileFeedback(
          "Não foi possível abrir esta imagem. Tente outro arquivo.",
          true,
        );
      });

      reader.readAsDataURL(file);
    }

    function closePhotoEditor() {
      photoEditor.hidden = true;
      cropImage.removeAttribute("src");
      cropImage.removeAttribute("style");
      photoInput.value = "";
      photoState.dragging = false;
    }

    function savePhoto() {
      if (!cropImage.naturalWidth || photoEditor.hidden) {
        return;
      }

      const stageRect = cropStage.getBoundingClientRect();
      const scale = photoState.baseScale * photoState.zoom;
      const scaledWidth = cropImage.naturalWidth * scale;
      const scaledHeight = cropImage.naturalHeight * scale;
      const imageLeft =
        (stageRect.width - scaledWidth) / 2 + photoState.offsetX;
      const imageTop =
        (stageRect.height - scaledHeight) / 2 + photoState.offsetY;
      const sourceX = clamp((0 - imageLeft) / scale, 0, cropImage.naturalWidth);
      const sourceY = clamp((0 - imageTop) / scale, 0, cropImage.naturalHeight);
      const sourceWidth = clamp(
        stageRect.width / scale,
        1,
        cropImage.naturalWidth - sourceX,
      );
      const sourceHeight = clamp(
        stageRect.height / scale,
        1,
        cropImage.naturalHeight - sourceY,
      );
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d");

      if (!context) {
        showProfileFeedback("Não foi possível preparar a foto do perfil.", true);
        return;
      }

      canvas.width = AVATAR_CANVAS_SIZE;
      canvas.height = AVATAR_CANVAS_SIZE;
      context.drawImage(
        cropImage,
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight,
        0,
        0,
        AVATAR_CANVAS_SIZE,
        AVATAR_CANVAS_SIZE,
      );

      const updatedSession = Object.assign({}, session, {
        avatarImage: canvas.toDataURL("image/jpeg", 0.82),
      });

      if (!writeSession(updatedSession)) {
        showProfileFeedback("Não foi possível salvar a foto neste navegador.", true);
        return;
      }

      session = updatedSession;
      applySession(widget, session);
      closePhotoEditor();
      setView(widget, "profile");
      showProfileFeedback("Foto do perfil atualizada.", false);
    }

    changePhotoButton.addEventListener("click", () => {
      photoInput.click();
    });

    photoInput.addEventListener("change", () => {
      openPhotoEditor(photoInput.files && photoInput.files[0]);
    });

    zoomInput.addEventListener("input", () => {
      photoState.zoom = Number(zoomInput.value) || 1;
      renderCropImage();
    });

    cropStage.addEventListener("pointerdown", (event) => {
      if (!cropImage.naturalWidth || photoEditor.hidden) {
        return;
      }

      photoState.dragging = true;
      photoState.startX = event.clientX;
      photoState.startY = event.clientY;
      photoState.startOffsetX = photoState.offsetX;
      photoState.startOffsetY = photoState.offsetY;
      cropStage.setPointerCapture(event.pointerId);
    });

    cropStage.addEventListener("pointermove", (event) => {
      if (!photoState.dragging) {
        return;
      }

      photoState.offsetX =
        photoState.startOffsetX + event.clientX - photoState.startX;
      photoState.offsetY =
        photoState.startOffsetY + event.clientY - photoState.startY;
      renderCropImage();
    });

    ["pointerup", "pointercancel"].forEach((eventName) => {
      cropStage.addEventListener(eventName, (event) => {
        photoState.dragging = false;

        if (cropStage.hasPointerCapture(event.pointerId)) {
          cropStage.releasePointerCapture(event.pointerId);
        }
      });
    });

    photoEditor.querySelectorAll("[data-photo-cancel]").forEach((button) => {
      button.addEventListener("click", closePhotoEditor);
    });

    photoEditor
      .querySelector("[data-photo-save]")
      .addEventListener("click", savePhoto);

    window.addEventListener("resize", renderCropImage);

    widget.querySelector("[data-logout]").addEventListener("click", () => {
      revokeSessionToken();
      accountStore.clearSession();
    });

    widget
      .querySelector("[data-switch-account]")
      .addEventListener("click", () => {
        revokeSessionToken();
        accountStore.clearSession();
      });

    widget.querySelectorAll("[data-theme]").forEach((button) => {
      button.addEventListener("click", () => {
        session = Object.assign({}, session, { theme: button.dataset.theme });
        writeSession(session);
        applySession(widget, session);
      });
    });

    const textScaleSelect = widget.querySelector("[data-a11y-text-scale]");
    if (textScaleSelect) {
      textScaleSelect.addEventListener("change", () => {
        const selectedScale = Number(textScaleSelect.value);
        const accessibility = normalizeAccessibility(session.accessibility);
        accessibility.textScale = TEXT_SCALE_OPTIONS.includes(selectedScale)
          ? selectedScale
          : 0;
        session = Object.assign({}, session, { accessibility });
        writeSession(session);
        applySession(widget, session);
      });
    }

    widget.querySelectorAll("[data-a11y]").forEach((button) => {
      button.addEventListener("click", () => {
        const key = button.dataset.a11y;
        const accessibility = normalizeAccessibility(session.accessibility);

        if (!Object.prototype.hasOwnProperty.call(accessibility, key)) {
          return;
        }

        accessibility[key] = !accessibility[key];
        session = Object.assign({}, session, { accessibility });
        writeSession(session);
        applySession(widget, session);
      });
    });

    widget
      .querySelector(".account-profile-form")
      .addEventListener("submit", (event) => {
        event.preventDefault();

        let firstName = widget
          .querySelector("[data-profile-first]")
          .value.trim();
        let lastName = widget
          .querySelector("[data-profile-last]")
          .value.trim();

        try {
          firstName = validateProfileName(firstName, {
            fieldName: "nome",
            maxLength: 60,
          });
          lastName = validateProfileName(lastName, {
            fieldName: "sobrenome",
            maxLength: 80,
          });
        } catch (error) {
          showProfileFeedback(error.message || "Revise os dados do perfil.", true);
          return;
        }

        session = Object.assign({}, session, {
          firstName: firstName || session.profile,
          lastName,
        });

        session.initials = getInitials(session);
        writeSession(session);
        applySession(widget, session);
        setView(widget, "menu");
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
