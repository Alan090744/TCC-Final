(function () {
  const api = window.CPSApi;
  const tabs = Array.from(document.querySelectorAll(".tabs button"));
  const timeline = document.querySelector(".timeline");
  const courseGrid = document.querySelector(".course-grid");
  const startButton = document.querySelector(".start");
  const courseCards = courseGrid
    ? Array.from(courseGrid.querySelectorAll(".course-card"))
    : [];
  const progressByTitle = new Map();

  if (!tabs.length || !timeline) {
    return;
  }

  const trails = {
    recomendado: [
      ["HTML & CSS Completo", "Base visual e semantica para criar paginas web"],
      ["JavaScript do Zero ao Avancado", "Logica e interatividade para o front-end"],
      ["Tailwind CSS Masterclass", "CSS moderno para acelerar interfaces"],
      ["React & TypeScript", "Componentes e apps front-end mais robustos"],
      ["Figma para Developers", "Design e prototipos para planejar telas"],
      ["Banco de Dados SQL & NoSQL", "Persistencia para guardar dados reais"],
      ["Node.js & Express", "APIs em JavaScript para conectar o front ao back"],
      ["Python & Django", "Back-end completo em outra stack"],
      ["UI/UX Design Avancado", "Experiencia do usuario em nivel avancado"],
    ],
    frontend: [
      ["HTML & CSS Completo", "Estrutura, estilos e responsividade"],
      ["JavaScript do Zero ao Avancado", "DOM, eventos, async e APIs"],
      ["Tailwind CSS Masterclass", "Interfaces rapidas com utility-first CSS"],
      ["React & TypeScript", "Componentes robustos e tipados"],
    ],
    backend: [
      ["Banco de Dados SQL & NoSQL", "Modelagem e consultas"],
      ["Node.js & Express", "APIs REST e autenticacao"],
      ["Python & Django", "Aplicacoes web completas"],
    ],
    design: [
      ["Figma para Developers", "Prototipos e design systems"],
      ["UI/UX Design Avancado", "Pesquisa, usabilidade e fluxos"],
    ],
  };

  function normalizeText(value) {
    return api && api.normalizeText
      ? api.normalizeText(value)
      : (value || "")
          .trim()
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
  }

  function getTabKey(tab) {
    const text = tab.textContent.toLowerCase();

    if (text.includes("front")) return "frontend";
    if (text.includes("back")) return "backend";
    if (text.includes("ui") || text.includes("ux")) return "design";

    return "recomendado";
  }

  function getCourseSlug(title) {
    return normalizeText(title)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  }

  function getProgressForTitle(title) {
    return progressByTitle.get(normalizeText(title)) || 0;
  }

  function setCardProgress(card, progress) {
    const safeProgress = Math.max(0, Math.min(100, Number(progress) || 0));
    const badge = card.querySelector(".progress");

    if (!badge) {
      return;
    }

    badge.style.setProperty("--value", safeProgress);
    badge.textContent = `${safeProgress}%`;
    badge.setAttribute("aria-label", `Progresso de ${safeProgress} porcento`);
    card.dataset.progress = String(safeProgress);
  }

  function prepareCourseCards() {
    courseCards.forEach((card) => {
      const title = card.querySelector("h3");
      const link = card.querySelector('a[href^="pagina3.html"]');
      const badge = card.querySelector(".progress");

      if (!title) {
        return;
      }

      card.dataset.title = title.textContent.trim();
      setCardProgress(card, badge?.dataset.progress || parseInt(badge?.textContent || "0", 10));

      if (link) {
        link.href = `pagina3.html?curso=${getCourseSlug(title.textContent)}`;
      }
    });
  }

  function orderCourseCardsByTrail(trailKey) {
    if (!courseGrid) {
      return;
    }

    const selectedTrail = trails[trailKey] || trails.recomendado;
    const orderByTitle = new Map(
      selectedTrail.map((item, index) => [normalizeText(item[0]), index]),
    );
    const fallbackOrder = selectedTrail.length;

    courseCards
      .slice()
      .sort((a, b) => {
        const orderA = orderByTitle.has(normalizeText(a.dataset.title))
          ? orderByTitle.get(normalizeText(a.dataset.title))
          : fallbackOrder;
        const orderB = orderByTitle.has(normalizeText(b.dataset.title))
          ? orderByTitle.get(normalizeText(b.dataset.title))
          : fallbackOrder;
        const titleA = a.dataset.title || "";
        const titleB = b.dataset.title || "";

        return orderA - orderB || titleA.localeCompare(titleB);
      })
      .forEach((card) => courseGrid.appendChild(card));
  }

  function renderTrail(items) {
    timeline.innerHTML = items
      .map(
        (item, index) => `
      <li>
        <span>${index + 1}</span>
        <div>
          <h3>${item[0]}</h3>
          <p>${item[1]} - ${getProgressForTitle(item[0])}% concluído</p>
        </div>
      </li>
    `,
      )
      .join("");

    timeline.classList.remove("is-changing");
    void timeline.offsetWidth;
    timeline.classList.add("is-changing");
  }

  function activateTab(tab) {
    tabs.forEach((item) => {
      const isActive = item === tab;

      item.classList.toggle("active", isActive);
      item.setAttribute("aria-pressed", isActive ? "true" : "false");
    });

    const trailKey = getTabKey(tab);

    renderTrail(trails[trailKey]);
    filterCourseCardsByTrail(trailKey, false);
  }

  function getActiveTrailKey() {
    return getTabKey(tabs.find((tab) => tab.classList.contains("active")) || tabs[0]);
  }

  function getFirstTrailCourseUrl(trailKey) {
    const firstCourse = (trails[trailKey] || trails.recomendado)[0];

    if (!firstCourse) {
      return "pagina3.html";
    }

    const firstCourseTitle = firstCourse[0];
    const matchingCard = courseCards.find(
      (card) => normalizeText(card.dataset.title) === normalizeText(firstCourseTitle),
    );
    const matchingLink = matchingCard
      ? matchingCard.querySelector('a[href^="pagina3.html"]')
      : null;

    return matchingLink
      ? matchingLink.href
      : `pagina3.html?curso=${getCourseSlug(firstCourseTitle)}`;
  }

  function filterCourseCardsByTrail(trailKey, shouldScroll) {
    if (!courseGrid) {
      return;
    }

    const wantedTitles = new Set(
      (trails[trailKey] || trails.recomendado).map((item) => normalizeText(item[0])),
    );

    orderCourseCardsByTrail(trailKey);

    courseCards.forEach((card) => {
      const shouldShow = wantedTitles.has(normalizeText(card.dataset.title));

      card.hidden = !shouldShow;
      card.style.display = shouldShow ? "" : "none";
    });

    if (shouldScroll) {
      courseGrid.scrollIntoView({
        behavior:
          document.documentElement.classList.contains("cps-a11y-reduced-motion") ||
          window.matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "auto"
            : "smooth",
        block: "start",
      });
    }
  }

  async function loadProgress() {
    if (!api || !api.listEnrollments) {
      activateTab(tabs.find((tab) => tab.classList.contains("active")) || tabs[0]);
      return;
    }

    try {
      const enrollments = await api.listEnrollments("Aluno");

      enrollments.forEach((enrollment) => {
        if (!enrollment.course) {
          return;
        }

        progressByTitle.set(
          normalizeText(enrollment.course.title),
          enrollment.progress_percentage || 0,
        );
      });

      courseCards.forEach((card) => {
        setCardProgress(card, getProgressForTitle(card.dataset.title));
      });
    } catch (error) {
      courseCards.forEach((card) => setCardProgress(card, 0));
    }

    activateTab(tabs.find((tab) => tab.classList.contains("active")) || tabs[0]);
  }

  tabs.forEach((tab) => {
    tab.type = "button";
    tab.setAttribute(
      "aria-pressed",
      tab.classList.contains("active") ? "true" : "false",
    );
    tab.addEventListener("click", () => activateTab(tab));
  });

  if (startButton) {
    startButton.addEventListener("click", () => {
      const trailKey = getActiveTrailKey();

      window.location.href = getFirstTrailCourseUrl(trailKey);
    });
  }

  prepareCourseCards();
  loadProgress();
})();
