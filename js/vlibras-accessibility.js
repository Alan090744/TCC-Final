(function () {
  const VLibrasSources = [
    {
      appUrl: "https://vlibras.gov.br/app",
      scriptUrl: "https://vlibras.gov.br/app/vlibras-plugin.js",
    },
    {
      appUrl: "https://vlibras.gov.br/app",
      scriptUrl:
        "https://cdn.jsdelivr.net/gh/spbgovbr-vlibras/vlibras-portal@sgd/app/vlibras-plugin.js?v=20260510",
    },
  ];
  const TutorialSeenPrefix = "cpsInteractiveTutorialSeenV2:";
  const pageName = window.location.pathname.split("/").pop() || "site.html";

  const pageTours = {
    "site.html": {
      title: "Tutorial do site",
      buttonLabel: "Abrir tutorial interativo",
      ariaLabel: "Tutorial interativo da CPS Academy",
      autoStart: true,
      steps: [
        {
          title: "Bem-vindo à CPS Academy",
          text:
            "Este tutorial apresenta as principais áreas do site. Use Próximo para ver o que cada botão e seção faz.",
        },
        {
          selector: ".hero-content",
          title: "Página inicial",
          text:
            "Aqui o usuário entende a proposta da plataforma: aprender programação com cursos, trilhas e acompanhamento de progresso.",
        },
        {
          selector: '.nav-actions a[href*="perfil=professor"]',
          title: "Botão Professor",
          text:
            "Leva para o login do professor. Depois de entrar, o professor publica aulas, responde dúvidas e avalia alunos.",
        },
        {
          selector: '.nav-actions a[href*="perfil=aluno"]',
          title: "Botão Login",
          text:
            "Leva para o login do aluno. O aluno acessa cursos, aulas, progresso e suporte.",
        },
        {
          selector: '.hero-buttons .primary[href*="login.html"]',
          title: "Comece Agora",
          text:
            "Leva o usuário para o login de aluno antes de acessar os cursos.",
        },
        {
          selector: ".hero-buttons .secondary",
          title: "Ver Cursos",
          text:
            "Também abre a lista de cursos. É uma opção direta para quem quer explorar o catálogo antes de começar.",
        },
        {
          selector: ".filters",
          title: "Filtros de cursos",
          text:
            "Esses botões mostram cursos por área: Todos, Front-end, Back-end ou UI/UX Design.",
        },
        {
          selector: ".courses-preview .course-card",
          title: "Cards de curso",
          text:
            "Cada card mostra nome, nível, duração e quantidade de alunos. O botão Ver Curso abre a página da aula.",
        },
        {
          selector: ".learning .accordion",
          title: "O que você vai aprender",
          text:
            "Esta seção resume os assuntos estudados. O usuário pode abrir cada item para ver mais detalhes.",
        },
        {
          selector: "[vw-access-button]",
          title: "VLibras",
          text:
            "O botão azul do VLibras permanece no canto direito. Ele abre o avatar para traduzir textos em Libras.",
        },
      ],
    },
    "login.html": {
      title: "Tutorial do login",
      buttonLabel: "Abrir tutorial do login",
      ariaLabel: "Tutorial interativo da página de login",
      steps: [
        {
          selector: ".login-panel",
          action: "showStudentLogin",
          title: "Página de login",
          text:
            "Esta página separa o acesso de alunos e professores para levar cada perfil ao ambiente correto.",
        },
        {
          selector: ".role-switch",
          action: "showStudentLogin",
          title: "Escolha do perfil",
          text:
            "Use Aluno ou Professor para trocar o tipo de acesso antes de preencher e-mail e senha.",
        },
        {
          selector: ".student-form .field",
          action: "showStudentLogin",
          title: "Campos de acesso",
          text:
            "Aqui o usuário informa e-mail e senha. O site valida os dados antes de entrar.",
        },
        {
          selector: ".student-form .submit-btn",
          action: "showStudentLogin",
          title: "Entrar como aluno",
          text:
            "Este botão autentica o aluno e abre a área de cursos e aulas.",
        },
        {
          selector: "[data-open-register]",
          action: "showStudentLogin",
          title: "Cadastre-se",
          text:
            "Abre o cadastro quando o usuário ainda não tem conta. O formulário de login fica oculto para manter a tela mais simples.",
        },
        {
          selector: "#student-register-form",
          action: "showRegister",
          title: "Formulário de cadastro",
          text:
            "Aqui o aluno informa nome, sobrenome, e-mail e senha. O site confere os campos no navegador e o backend valida novamente antes de gravar.",
        },
        {
          selector: "#student-register-form .submit-btn",
          action: "showRegister",
          title: "Criar conta",
          text:
            "Este botão cria a conta do aluno e libera o acesso à plataforma quando a API confirma o cadastro.",
        },
        {
          selector: "[data-close-register]",
          action: "showRegister",
          title: "Já tenho conta",
          text:
            "Volta para o login de aluno quando o usuário já possui cadastro.",
        },
        {
          selector: 'label[for="role-professor"]',
          action: "showTeacherLogin",
          title: "Entrar como professor",
          text:
            "Ao selecionar Professor, o formulário muda para o portal docente com acesso restrito.",
        },
        {
          selector: ".professor-form .field",
          action: "showTeacherLogin",
          title: "Acesso do professor",
          text:
            "O professor usa e-mail e senha próprios para publicar aulas, responder dúvidas e avaliar os alunos.",
        },
        {
          selector: ".professor-form .submit-btn",
          action: "showTeacherLogin",
          title: "Entrar no portal docente",
          text:
            "Depois da autenticação, este acesso abre a área administrativa do professor.",
        },
      ],
    },
    "pagina2.html": {
      title: "Tutorial dos cursos",
      buttonLabel: "Abrir tutorial dos cursos",
      ariaLabel: "Tutorial interativo da página de cursos",
      steps: [
        {
          selector: ".page-hero",
          title: "Página de cursos",
          text:
            "Esta página mostra as trilhas recomendadas e o catálogo completo de cursos disponíveis.",
        },
        {
          selector: ".back",
          title: "Voltar",
          text:
            "Este botão retorna para a página inicial.",
        },
        {
          selector: ".tabs",
          title: "Trilhas",
          text:
            "Os botões de trilha reorganizam a ordem recomendada dos estudos por objetivo.",
        },
        {
          selector: ".timeline",
          title: "Ordem sugerida",
          text:
            "A linha do tempo mostra por onde começar e qual curso fazer em seguida.",
        },
        {
          selector: ".start",
          title: "Iniciar trilha",
          text:
            "Este botão abre a primeira aula recomendada para começar a estudar.",
        },
        {
          selector: ".course-card .progress",
          title: "Progresso",
          text:
            "O círculo mostra o progresso do aluno naquele curso.",
        },
        {
          selector: ".course-card a",
          title: "Ver Curso",
          text:
            "Abre a página de aula do curso escolhido.",
        },
      ],
    },
    "pagina3.html": {
      title: "Tutorial da aula",
      buttonLabel: "Abrir tutorial da aula",
      ariaLabel: "Tutorial interativo da página de aula",
      steps: [
        {
          selector: ".course-hero",
          title: "Página da aula",
          text:
            "Esta página reúne o player, o conteúdo do curso, o progresso e o envio de dúvidas.",
        },
        {
          selector: ".back",
          title: "Voltar aos cursos",
          text:
            "Este botão retorna para a lista de cursos.",
        },
        {
          selector: ".player",
          title: "Player da aula",
          text:
            "Aqui o aluno assiste ao vídeo da aula selecionada.",
        },
        {
          selector: ".sidebar",
          title: "Conteúdo do curso",
          text:
            "A lista lateral permite escolher outra aula do mesmo curso.",
        },
        {
          selector: ".lesson-complete-button",
          title: "Marcar como concluída",
          text:
            "Depois de selecionar uma aula, este botão salva o progresso do aluno.",
        },
        {
          selector: ".student-question-form",
          title: "Dúvidas do curso",
          text:
            "O aluno usa este formulário para enviar perguntas ao professor.",
        },
        {
          selector: ".student-question-form button",
          title: "Enviar dúvida",
          text:
            "Este botão envia a pergunta para a área de suporte do professor.",
        },
      ],
    },
    "professor.html": {
      title: "Tutorial do professor",
      buttonLabel: "Abrir tutorial do professor",
      ariaLabel: "Tutorial interativo do painel do professor",
      steps: [
        {
          selector: ".teacher-tabs",
          title: "Painel do professor",
          text:
            "Essas abas levam para vídeo aulas, avaliação de alunos e suporte.",
        },
        {
          selector: "[data-open-lesson-form]",
          title: "Nova Aula",
          text:
            "Abre o formulário para cadastrar uma nova vídeo aula.",
        },
        {
          selector: ".lesson-list",
          title: "Lista de aulas",
          text:
            "Mostra as aulas publicadas ou em rascunho. O professor pode acompanhar e remover conteúdos.",
        },
        {
          selector: ".teacher-tabs a:nth-child(2)",
          title: "Avaliar Alunos",
          text:
            "Abre a página para registrar notas, feedback e status de cada aluno.",
        },
        {
          selector: ".teacher-tabs a:nth-child(3)",
          title: "Suporte",
          text:
            "Abre a página para responder dúvidas enviadas pelos alunos.",
        },
      ],
    },
    "professor-avaliar.html": {
      title: "Tutorial de avaliação",
      buttonLabel: "Abrir tutorial de avaliação",
      ariaLabel: "Tutorial interativo da avaliação de alunos",
      steps: [
        {
          selector: ".teacher-tabs",
          title: "Áreas do professor",
          text:
            "Use as abas para alternar entre aulas, avaliações e suporte.",
        },
        {
          selector: ".student-list",
          title: "Lista de alunos",
          text:
            "A tabela mostra aluno, curso, progresso, conclusão, nota e status.",
        },
        {
          selector: "[data-evaluate-student]",
          title: "Avaliar",
          text:
            "Abre o formulário para registrar nota, feedback e status do aluno.",
        },
      ],
    },
    "professor-suporte.html": {
      title: "Tutorial de suporte",
      buttonLabel: "Abrir tutorial de suporte",
      ariaLabel: "Tutorial interativo do suporte ao aluno",
      steps: [
        {
          selector: ".teacher-tabs",
          title: "Suporte do professor",
          text:
            "Esta página concentra as dúvidas enviadas pelos alunos.",
        },
        {
          selector: "[data-call-button]",
          title: "Iniciar Videochamada",
          text:
            "Ativa o modo de atendimento ao vivo para orientar o aluno por videochamada.",
        },
        {
          selector: ".support-list",
          title: "Chamados dos alunos",
          text:
            "Cada card mostra a pergunta, o aluno, o curso e o status do atendimento.",
        },
        {
          selector: ".answer-form input",
          title: "Campo de resposta",
          text:
            "Digite aqui a resposta para a dúvida selecionada.",
        },
        {
          selector: ".answer-form button",
          title: "Enviar resposta",
          text:
            "Envia a resposta ao aluno e marca o chamado como respondido.",
        },
      ],
    },
  };

  const tour = pageTours[pageName] || pageTours["site.html"];
  const tutorialSeenKey = `${TutorialSeenPrefix}${pageName}`;

  function createButton(className, label, iconClass) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;

    if (iconClass) {
      button.innerHTML = `<i class="${iconClass}" aria-hidden="true"></i>${
        label ? ` <span>${label}</span>` : ""
      }`;
    } else {
      button.textContent = label;
    }

    return button;
  }

  function hasSeenSiteTutorial() {
    try {
      return localStorage.getItem(tutorialSeenKey) === "true";
    } catch (error) {
      return false;
    }
  }

  function markSiteTutorialAsSeen() {
    try {
      localStorage.setItem(tutorialSeenKey, "true");
    } catch (error) {}
  }

  function ensureVLibrasMarkup() {
    if (document.querySelector("[vw].enabled")) {
      return;
    }

    const container = document.createElement("div");
    container.setAttribute("vw", "");
    container.className = "enabled";
    container.innerHTML = `
      <div vw-access-button class="active"></div>
      <div vw-plugin-wrapper>
        <div class="vw-plugin-top-wrapper"></div>
      </div>
    `;
    document.body.append(container);
  }

  function initVLibras(source, attempt = 0) {
    ensureVLibrasMarkup();

    if (window.__cpsVLibrasReady) {
      return true;
    }

    if (window.VLibras && window.VLibras.Widget) {
      window.__cpsVLibrasReady = true;
      new window.VLibras.Widget(source.appUrl);
      document.documentElement.classList.add("vlibras-ready");
      document.documentElement.classList.remove("vlibras-unavailable");
      return true;
    }

    if (attempt < 50) {
      window.setTimeout(() => initVLibras(source, attempt + 1), 250);
    } else {
      document.documentElement.classList.add("vlibras-unavailable");
    }

    return false;
  }

  function loadVLibrasScript(sourceIndex = 0) {
    const source = VLibrasSources[sourceIndex];

    if (!source) {
      document.documentElement.classList.add("vlibras-unavailable");
      return;
    }

    if (document.querySelector(`script[src="${source.scriptUrl}"]`)) {
      initVLibras(source);
      return;
    }

    const script = document.createElement("script");
    script.src = source.scriptUrl;
    script.async = true;
    script.defer = true;
    script.onload = () => initVLibras(source);
    script.onerror = () => {
      loadVLibrasScript(sourceIndex + 1);
    };
    document.head.append(script);
    initVLibras(source);
  }

  function dispatchActivation(element) {
    const eventOptions = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
    };

    ["pointerdown", "mousedown", "pointerup", "mouseup", "click"].forEach((eventName) => {
      try {
        element.dispatchEvent(new MouseEvent(eventName, eventOptions));
      } catch (error) {
        element.dispatchEvent(new Event(eventName, { bubbles: true, cancelable: true }));
      }
    });
  }

  function activateVLibrasButton() {
    const button =
      document.querySelector("#vlibras-button") ||
      document.querySelector("[vw-access-button] button") ||
      document.querySelector("[vw-access-button]");

    if (!button) {
      return false;
    }

    if (typeof button.click === "function") {
      button.click();
    } else {
      dispatchActivation(button);
    }

    return true;
  }

  function isVisible(element) {
    if (!element) {
      return false;
    }

    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      style.display !== "none" &&
      style.visibility !== "hidden"
    );
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function shouldReduceMotion() {
    return (
      document.documentElement.classList.contains("cps-a11y-reduced-motion") ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  function initGuide() {
    if (document.querySelector(".accessibility-guide")) {
      loadVLibrasScript();
      return;
    }

    ensureVLibrasMarkup();

    const steps = tour.steps || [];
    let currentStepIndex = 0;
    let currentTarget = null;
    let isTourOpen = false;
    let positionFrame = 0;

    const toggle = createButton(
      "accessibility-guide-toggle",
      "",
      "fa-solid fa-question",
    );
    toggle.setAttribute("aria-label", tour.buttonLabel || "Abrir tutorial");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-controls", "accessibility-guide");
    toggle.setAttribute("title", tour.buttonLabel || "Abrir tutorial");

    const overlay = document.createElement("div");
    overlay.className = "accessibility-tour-overlay";
    overlay.hidden = true;

    const highlight = document.createElement("div");
    highlight.className = "accessibility-tour-highlight";
    highlight.hidden = true;

    const panel = document.createElement("section");
    panel.className = "accessibility-guide";
    panel.id = "accessibility-guide";
    panel.hidden = true;
    panel.setAttribute("aria-label", tour.ariaLabel || "Tutorial interativo");
    panel.setAttribute("role", "dialog");

    const head = document.createElement("div");
    head.className = "accessibility-guide-head";

    const headingWrap = document.createElement("div");
    headingWrap.className = "accessibility-tour-heading";

    const progress = document.createElement("p");
    progress.className = "accessibility-tour-progress";

    const title = document.createElement("h2");

    const close = createButton("accessibility-guide-close", "", "fa-solid fa-xmark");
    close.setAttribute("aria-label", "Fechar tutorial");

    const body = document.createElement("div");
    body.className = "accessibility-guide-body";

    const contentToTranslate = document.createElement("div");
    contentToTranslate.className = "accessibility-guide-content";
    contentToTranslate.tabIndex = 0;

    const copy = document.createElement("p");
    copy.className = "accessibility-tour-copy";

    const hint = document.createElement("p");
    hint.className = "accessibility-tour-hint";
    hint.textContent =
      "O item destacado na tela é a parte explicada neste passo.";

    const live = document.createElement("p");
    live.className = "accessibility-live";
    live.setAttribute("role", "status");
    live.setAttribute("aria-live", "polite");

    const tools = document.createElement("div");
    tools.className = "accessibility-tour-tools";

    const translate = createButton(
      "accessibility-focus-vlibras",
      "Traduzir em Libras",
      "fa-solid fa-hands",
    );

    const actions = document.createElement("div");
    actions.className = "accessibility-guide-actions";

    const skip = createButton("accessibility-tour-skip", "Pular");
    const previous = createButton("accessibility-tour-prev", "Voltar");
    const next = createButton("accessibility-tour-next", "Próximo");

    function getStepTarget(step) {
      if (!step.selector) {
        return null;
      }

      const targets = Array.from(document.querySelectorAll(step.selector));
      return targets.find(isVisible) || null;
    }

    function setLoginRole(roleInput) {
      if (!roleInput || roleInput.checked) {
        return;
      }

      roleInput.checked = true;
      roleInput.dispatchEvent(new Event("change", { bubbles: true }));
    }

    function runStepAction(action) {
      if (!action || pageName !== "login.html") {
        return;
      }

      const loginPanel = document.querySelector(".login-panel");
      const roleStudent = document.getElementById("role-aluno");
      const roleTeacher = document.getElementById("role-professor");
      const openRegister = document.querySelector("[data-open-register]");
      const closeRegister = document.querySelector("[data-close-register]");

      if (action === "showRegister") {
        if (loginPanel?.dataset.authView !== "register") {
          openRegister?.click();
        }
        return;
      }

      if (loginPanel?.dataset.authView === "register") {
        closeRegister?.click();
      }

      if (action === "showTeacherLogin") {
        setLoginRole(roleTeacher);
        return;
      }

      if (action === "showStudentLogin") {
        setLoginRole(roleStudent);
      }
    }

    function updatePanelPosition() {
      if (!isTourOpen) {
        return;
      }

      const gap = 14;
      const edge = 14;
      const panelRect = panel.getBoundingClientRect();

      if (!currentTarget || !isVisible(currentTarget)) {
        highlight.hidden = true;
        overlay.hidden = false;
        panel.style.left = `${clamp(
          (window.innerWidth - panelRect.width) / 2,
          edge,
          window.innerWidth - panelRect.width - edge,
        )}px`;
        panel.style.top = `${Math.max(72, window.innerHeight * 0.16)}px`;
        return;
      }

      const rect = currentTarget.getBoundingClientRect();
      const highlightPad = 7;
      overlay.hidden = true;
      highlight.hidden = false;
      const highlightLeft = Math.max(edge, rect.left - highlightPad);
      const highlightTop = Math.max(edge, rect.top - highlightPad);
      highlight.style.left = `${highlightLeft}px`;
      highlight.style.top = `${highlightTop}px`;
      highlight.style.width = `${Math.min(
        rect.width + highlightPad * 2,
        window.innerWidth - highlightLeft - edge,
      )}px`;
      highlight.style.height = `${Math.min(
        rect.height + highlightPad * 2,
        window.innerHeight - highlightTop - edge,
      )}px`;

      const preferredLeft = rect.left + rect.width / 2 - panelRect.width / 2;
      const left = clamp(preferredLeft, edge, window.innerWidth - panelRect.width - edge);
      const belowTop = rect.bottom + gap;
      const aboveTop = rect.top - panelRect.height - gap;
      const hasSpaceBelow = belowTop + panelRect.height <= window.innerHeight - edge;
      const hasSpaceAbove = aboveTop >= edge;

      const desiredTop = hasSpaceBelow || !hasSpaceAbove ? belowTop : aboveTop;
      panel.style.left = `${left}px`;
      panel.style.top = `${clamp(
        desiredTop,
        edge,
        window.innerHeight - panelRect.height - edge,
      )}px`;
    }

    function schedulePositionUpdate(delay = 0) {
      window.clearTimeout(positionFrame);
      positionFrame = window.setTimeout(() => {
        window.requestAnimationFrame(updatePanelPosition);
      }, delay);
    }

    function showStep(index) {
      currentStepIndex = clamp(index, 0, steps.length - 1);
      const step = steps[currentStepIndex];
      runStepAction(step.action);
      currentTarget = getStepTarget(step);

      progress.textContent = `Passo ${currentStepIndex + 1} de ${steps.length}`;
      title.textContent = step.title;
      copy.textContent = step.text;
      previous.disabled = currentStepIndex === 0;
      next.textContent = currentStepIndex === steps.length - 1 ? "Finalizar" : "Próximo";
      hint.hidden = !currentTarget;
      live.textContent = `${step.title}. ${step.text}`;

      if (currentTarget && !step.selector.includes("[vw-access-button]")) {
        currentTarget.scrollIntoView({
          block: "center",
          inline: "nearest",
          behavior: shouldReduceMotion() ? "auto" : "smooth",
        });
        schedulePositionUpdate(260);
      } else {
        schedulePositionUpdate();
      }
    }

    function closeTour(message) {
      isTourOpen = false;
      panel.hidden = true;
      overlay.hidden = true;
      highlight.hidden = true;
      toggle.setAttribute("aria-expanded", "false");
      document.documentElement.classList.remove("accessibility-tour-active");
      live.textContent = message || "Tutorial fechado.";
      currentTarget = null;
    }

    function startTour(fromAutoStart) {
      if (!steps.length) {
        return;
      }

      isTourOpen = true;
      panel.hidden = false;
      toggle.setAttribute("aria-expanded", "true");
      document.documentElement.classList.add("accessibility-tour-active");
      showStep(0);

      if (fromAutoStart) {
        markSiteTutorialAsSeen();
      }
    }

    function selectCurrentText() {
      const range = document.createRange();
      const selection = window.getSelection();
      range.selectNodeContents(contentToTranslate);
      selection.removeAllRanges();
      selection.addRange(range);
      contentToTranslate.focus();
    }

    function openVLibras() {
      selectCurrentText();

      if (!initVLibras()) {
        live.textContent = "VLibras ainda está carregando. Tente novamente em alguns segundos.";
        return;
      }

      if (activateVLibrasButton()) {
        live.textContent = "Texto do tutorial selecionado e VLibras acionado.";
        window.setTimeout(() => {
          closeTour("Tutorial fechado para exibir o VLibras.");
        }, 150);
        return;
      }

      live.textContent = "Não encontrei o botão do VLibras nesta página.";
    }

    toggle.addEventListener("click", () => startTour(false));
    close.addEventListener("click", () => closeTour());
    skip.addEventListener("click", () => closeTour("Tutorial pulado."));
    previous.addEventListener("click", () => showStep(currentStepIndex - 1));
    next.addEventListener("click", () => {
      if (currentStepIndex === steps.length - 1) {
        closeTour("Tutorial finalizado.");
        markSiteTutorialAsSeen();
        return;
      }

      showStep(currentStepIndex + 1);
    });
    translate.addEventListener("click", openVLibras);

    window.addEventListener("resize", () => schedulePositionUpdate());
    window.addEventListener("scroll", () => schedulePositionUpdate(), true);
    document.addEventListener("keydown", (event) => {
      if (!isTourOpen) {
        return;
      }

      if (event.key === "Escape") {
        closeTour();
      }

      if (event.key === "ArrowRight") {
        next.click();
      }

      if (event.key === "ArrowLeft") {
        previous.click();
      }
    });

    headingWrap.append(progress, title);
    head.append(headingWrap, close);
    contentToTranslate.append(copy, hint);
    tools.append(translate);
    actions.append(skip, previous, next);
    body.append(contentToTranslate, tools, actions, live);
    panel.append(head, body);
    document.body.append(overlay, highlight, toggle, panel);

    if (!hasSeenSiteTutorial()) {
      window.setTimeout(() => startTour(true), 700);
    }

    loadVLibrasScript();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initGuide);
  } else {
    initGuide();
  }
})();
