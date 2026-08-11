(function () {
  const api = window.CPSApi;
  const validation = window.CPSValidation;
  const courseTopics = {
    "HTML & CSS Completo": [
      "Introdu\u00e7\u00e3o ao HTML e CSS",
      "HTML Sem\u00e2ntico",
      "CSS Posicionamento e Layout",
      "Flexbox na pr\u00e1tica",
      "CSS Grid completo",
      "Projeto Final Landing Page",
    ],
    "JavaScript do Zero ao Avan\u00e7ado": [
      "Fundamentos do JavaScript",
      "Fun\u00e7\u00f5es e Escopo",
      "DOM e eventos",
      "Fetch API e Promises",
      "Projeto final",
    ],
    "React & TypeScript": [
      "Componentes e props",
      "Hooks essenciais",
      "TypeScript no React",
      "Estado global",
    ],
    "Node.js & Express": [
      "Criando APIs REST",
      "Rotas e middlewares",
      "Autentica\u00e7\u00e3o",
      "Persist\u00eancia de dados",
    ],
    "Python & Django": [
      "Models e migrations",
      "Views e rotas",
      "Django REST Framework",
      "Deploy",
    ],
    "Banco de Dados SQL & NoSQL": [
      "Modelagem de dados",
      "Consultas SQL",
      "PostgreSQL e MySQL",
      "MongoDB na pr\u00e1tica",
    ],
    "Figma para Developers": [
      "Interface do Figma",
      "Componentes e estilos",
      "Prot\u00f3tipos naveg\u00e1veis",
      "Design handoff",
    ],
    "UI/UX Design Avan\u00e7ado": [
      "Pesquisa com usu\u00e1rios",
      "Arquitetura da informa\u00e7\u00e3o",
      "Prot\u00f3tipos no Figma",
      "Design system",
    ],
    "Tailwind CSS Masterclass": [
      "Fundamentos utility-first",
      "Layout responsivo",
      "Componentes com Tailwind",
      "Customiza\u00e7\u00e3o do tema",
    ],
  };
  let apiCourses = [];

  function pulse(element) {
    if (!element) {
      return;
    }

    element.classList.remove("is-clicking");
    void element.offsetWidth;
    element.classList.add("is-clicking");

    window.setTimeout(() => {
      element.classList.remove("is-clicking");
    }, 360);
  }

  function todayISO() {
    return new Date().toISOString().slice(0, 10);
  }

  function formatDate(value) {
    if (!value) {
      return todayISO();
    }

    return value.slice(0, 10);
  }

  function escapeHTML(value) {
    const element = document.createElement("span");
    element.textContent = value == null ? "" : String(value);
    return element.innerHTML;
  }

  function setFeedback(element, message, isError) {
    if (!element) {
      return;
    }

    element.textContent = message;
    element.classList.toggle("is-error", Boolean(isError));
  }

  function cleanTextInput(value, options) {
    if (validation && validation.cleanText) {
      return validation.cleanText(value, options);
    }

    return (value || "").trim();
  }

  function cleanUrlInput(value, options) {
    if (validation && validation.validateUrl) {
      return validation.validateUrl(value, options);
    }

    return (value || "").trim();
  }

  function validateVideoFile(file) {
    if (validation && validation.validateVideoFile) {
      return validation.validateVideoFile(file);
    }

    return file || null;
  }

  function reportInputError(input, message) {
    if (input && input.setCustomValidity && input.reportValidity) {
      input.setCustomValidity(message);
      input.reportValidity();
      window.setTimeout(() => input.setCustomValidity(""), 0);
    }
  }

  function setSelectOptions(select, items, placeholder) {
    if (!select) {
      return;
    }

    const current = select.value;
    select.replaceChildren();

    const first = document.createElement("option");
    first.value = "";
    first.textContent = placeholder;
    select.appendChild(first);

    items.forEach((item) => {
      const option = document.createElement("option");
      option.value = item;
      option.textContent = item;
      select.appendChild(option);
    });

    if (items.includes(current)) {
      select.value = current;
    }
  }

  async function getTopicsForCourse(courseTitle) {
    const fallback = courseTopics[courseTitle] || [];

    if (!api || !courseTitle) {
      return fallback;
    }

    const course = apiCourses.find(
      (item) => api.normalizeText(item.title) === api.normalizeText(courseTitle),
    );

    if (!course || !course.slug) {
      return fallback;
    }

    try {
      const detail = await api.getCourseBySlug(course.slug);
      const topics = (detail.modules || []).map((module) => module.title).filter(Boolean);
      return topics.length ? topics : fallback;
    } catch (error) {
      return fallback;
    }
  }

  async function setTopicOptions(courseSelect, topicSelect) {
    if (!courseSelect || !topicSelect) {
      return;
    }

    const topics = await getTopicsForCourse(courseSelect.value);
    setSelectOptions(
      topicSelect,
      topics,
      topics.length ? "Escolha o tópico..." : "Selecione um curso primeiro",
    );
  }

  function buildLessonCard(data) {
    const article = document.createElement("article");
    article.className = "lesson-card";
    article.dataset.source = data.sourceType || "url";
    if (data.id) {
      article.dataset.lessonId = data.id;
    }
    article.dataset.captionPtText = data.captionPtText || "";
    article.dataset.captionEnText = data.captionEnText || "";
    article.dataset.captionEsText = data.captionEsText || "";

    const icon = document.createElement("span");
    icon.className = "lesson-icon";
    icon.innerHTML = '<i class="fa-solid fa-video"></i>';

    const copy = document.createElement("div");
    copy.className = "lesson-copy";

    const title = document.createElement("h3");
    title.textContent = data.title;

    const meta = document.createElement("p");
    meta.append(document.createTextNode(`${data.course} `));

    const arrow = document.createElement("span");
    arrow.textContent = "->";
    meta.append(arrow);
    meta.append(document.createTextNode(` ${data.topic} `));

    const clock = document.createElement("i");
    clock.className = "fa-regular fa-clock";
    meta.append(clock);
    meta.append(document.createTextNode(` ${data.date}`));

    copy.append(title, meta);

    const actions = document.createElement("div");
    actions.className = "lesson-actions";

    const status = document.createElement("span");
    status.className = "status published";
    status.textContent = "Publicado";
    actions.appendChild(status);

    const captionsButton = document.createElement("button");
    captionsButton.className = "caption-lesson-button";
    captionsButton.type = "button";
    captionsButton.dataset.editCaptions = "";
    captionsButton.setAttribute("aria-label", `Editar legendas de ${data.title}`);
    captionsButton.title = "Editar legendas";
    captionsButton.innerHTML = '<i class="fa-solid fa-closed-captioning"></i>';
    actions.appendChild(captionsButton);

    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-lesson-button";
    deleteButton.type = "button";
    deleteButton.dataset.deleteLesson = "";
    deleteButton.setAttribute("aria-label", `Excluir vídeo aula ${data.title}`);
    deleteButton.title = "Excluir vídeo aula";
    deleteButton.innerHTML = '<i class="fa-regular fa-trash-can"></i>';
    actions.appendChild(deleteButton);

    article.append(icon, copy, actions);
    return article;
  }

  function lessonFromApi(lesson) {
    return {
      id: lesson.id,
      title: lesson.title,
      course: lesson.course_title || "Curso",
      topic: lesson.topic || "Topico",
      sourceType: lesson.video_file ? "upload" : "url",
      date: formatDate(lesson.created_at || lesson.updated_at),
      captionPtText: lesson.caption_pt_text || "",
      captionEnText: lesson.caption_en_text || "",
      captionEsText: lesson.caption_es_text || "",
    };
  }

  function renderTeacherLessonNotice(lessonList, title, text) {
    if (!lessonList) {
      return;
    }

    const article = document.createElement("article");
    article.className = "lesson-card lesson-card-empty";
    article.innerHTML = `
      <span class="lesson-icon"><i class="fa-solid fa-video"></i></span>
      <div class="lesson-copy">
        <h3>${escapeHTML(title)}</h3>
        <p>${escapeHTML(text)}</p>
      </div>
    `;

    lessonList.replaceChildren(article);
  }

  async function loadTeacherLessons(lessonList) {
    if (!lessonList) {
      return;
    }

    if (!api) {
      renderTeacherLessonNotice(
        lessonList,
        "Aulas indisponíveis",
        "A API local precisa estar ativa para listar vídeo aulas.",
      );
      return;
    }

    renderTeacherLessonNotice(lessonList, "Carregando aulas...", "Consultando o backend.");

    try {
      const lessons = api.listTeacherLessons
        ? await api.listTeacherLessons()
        : await api.listLessons();
      const sorted = lessons
        .slice()
        .sort((first, second) => (second.id || 0) - (first.id || 0))
        .slice(0, 12);

      if (!sorted.length) {
        renderTeacherLessonNotice(
          lessonList,
          "Nenhuma aula publicada",
          "Quando uma vídeo aula for publicada, ela aparecerá aqui.",
        );
        return;
      }

      lessonList.replaceChildren();
      sorted.forEach((lesson) => {
        lessonList.appendChild(buildLessonCard(lessonFromApi(lesson)));
      });
    } catch (error) {
      renderTeacherLessonNotice(
        lessonList,
        "Aulas indisponíveis",
        "Não foi possível consultar as vídeo aulas no backend.",
      );
    }
  }

  async function populateCourses(courseSelect, topicSelect) {
    if (!api || !courseSelect) {
      await setTopicOptions(courseSelect, topicSelect);
      return;
    }

    try {
      apiCourses = await api.getCourses();
      const courseTitles = apiCourses.map((course) => course.title);
      setSelectOptions(courseSelect, courseTitles, "Escolha o curso...");
    } catch (error) {}

    await setTopicOptions(courseSelect, topicSelect);
  }

  function initLessonPublisher() {
    const publisher = document.querySelector("[data-lesson-publisher]");
    const form = document.querySelector("[data-lesson-form]");
    const openButton = document.querySelector("[data-open-lesson-form]");
    const closeButton = document.querySelector("[data-close-lesson-form]");
    const titleInput = document.querySelector("[data-lesson-title]");
    const courseSelect = document.querySelector("[data-course-select]");
    const topicSelect = document.querySelector("[data-topic-select]");
    const urlField = document.querySelector("[data-url-field]");
    const uploadField = document.querySelector("[data-upload-field]");
    const urlInput = document.querySelector("[data-video-url]");
    const fileInput = document.querySelector("[data-video-file]");
    const captionPt = document.querySelector("[data-caption-pt]");
    const captionEn = document.querySelector("[data-caption-en]");
    const captionEs = document.querySelector("[data-caption-es]");
    const fileLabel = document.querySelector("[data-file-label]");
    const feedback = document.querySelector("[data-publisher-feedback]");
    const lessonList = document.querySelector(".lesson-list");
    const captionEditor = document.querySelector("[data-caption-editor]");
    const captionEditorForm = document.querySelector("[data-caption-editor-form]");
    const captionEditorTitle = document.querySelector("[data-caption-editor-title]");
    const captionEditorPt = document.querySelector("[data-caption-editor-pt]");
    const captionEditorEn = document.querySelector("[data-caption-editor-en]");
    const captionEditorEs = document.querySelector("[data-caption-editor-es]");
    const captionEditorFeedback = document.querySelector("[data-caption-editor-feedback]");
    const captionEditorClose = document.querySelector("[data-close-caption-editor]");
    let activeCaptionCard = null;
    let sourceType = "url";

    if (!publisher || !form || !openButton || !lessonList) {
      return;
    }

    function setSource(type) {
      sourceType = type;
      document.querySelectorAll("[data-source-option]").forEach((button) => {
        button.classList.toggle("active", button.dataset.sourceOption === type);
      });
      if (urlField) {
        urlField.hidden = type !== "url";
      }
      if (uploadField) {
        uploadField.hidden = type !== "upload";
      }
      setFeedback(feedback, "", false);
    }

    function closeCaptionEditor() {
      activeCaptionCard = null;
      if (captionEditor) {
        captionEditor.hidden = true;
      }
      if (captionEditorForm) {
        captionEditorForm.reset();
      }
      setFeedback(captionEditorFeedback, "", false);
    }

    function openCaptionEditor(card) {
      activeCaptionCard = card;

      if (!captionEditor || !card) {
        return;
      }

      if (captionEditorTitle) {
        captionEditorTitle.textContent =
          card.querySelector("h3")?.textContent || "Editar legendas";
      }
      if (captionEditorPt) {
        captionEditorPt.value = card.dataset.captionPtText || "";
      }
      if (captionEditorEn) {
        captionEditorEn.value = card.dataset.captionEnText || "";
      }
      if (captionEditorEs) {
        captionEditorEs.value = card.dataset.captionEsText || "";
      }

      captionEditor.hidden = false;
      captionEditor.scrollIntoView({ behavior: "smooth", block: "start" });
      captionEditorPt && captionEditorPt.focus();
      setFeedback(captionEditorFeedback, "", false);
    }

    async function resetForm() {
      form.reset();
      setSource("url");
      await setTopicOptions(courseSelect, topicSelect);
      if (fileLabel) {
        fileLabel.textContent = "Escolha um arquivo de video";
      }
      setFeedback(feedback, "", false);
    }

    openButton.addEventListener("click", () => {
      publisher.hidden = false;
      pulse(openButton);
      titleInput && titleInput.focus();
    });

    closeButton &&
      closeButton.addEventListener("click", () => {
        publisher.hidden = true;
        resetForm();
      });

    courseSelect &&
      courseSelect.addEventListener("change", () => {
        setTopicOptions(courseSelect, topicSelect);
      });

    document.querySelectorAll("[data-source-option]").forEach((button) => {
      button.addEventListener("click", () => {
        setSource(button.dataset.sourceOption);
        pulse(button);
      });
    });

    fileInput &&
      fileInput.addEventListener("change", () => {
        const file = fileInput.files && fileInput.files[0];
        if (file) {
          try {
            validateVideoFile(file);
          } catch (error) {
            fileInput.value = "";
            if (fileLabel) {
              fileLabel.textContent = "Escolha um arquivo de video";
            }
            setFeedback(feedback, error.message || "Arquivo de video invalido.", true);
            return;
          }
        }

        if (fileLabel) {
          fileLabel.textContent = file ? file.name : "Escolha um arquivo de video";
        }
      });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      let title = titleInput ? titleInput.value.trim() : "";
      let course = courseSelect ? courseSelect.value : "";
      let topic = topicSelect ? topicSelect.value : "";
      let url = urlInput ? urlInput.value.trim() : "";
      let file = fileInput && fileInput.files ? fileInput.files[0] : null;
      let captionPtText = captionPt ? captionPt.value.trim() : "";
      let captionEnText = captionEn ? captionEn.value.trim() : "";
      let captionEsText = captionEs ? captionEs.value.trim() : "";
      const publishButton = form.querySelector(".publish-button");

      try {
        title = cleanTextInput(title, {
          fieldName: "titulo da aula",
          maxLength: 120,
          required: true,
        });
        course = cleanTextInput(course, {
          fieldName: "curso",
          maxLength: 120,
          required: true,
        });
        topic = cleanTextInput(topic, {
          fieldName: "topico",
          maxLength: 120,
          required: true,
        });
        captionPtText = cleanTextInput(captionPtText, {
          fieldName: "legenda em portugues",
          maxLength: 20000,
          multiline: true,
        });
        captionEnText = cleanTextInput(captionEnText, {
          fieldName: "legenda em ingles",
          maxLength: 20000,
          multiline: true,
        });
        captionEsText = cleanTextInput(captionEsText, {
          fieldName: "legenda em espanhol",
          maxLength: 20000,
          multiline: true,
        });

        if (sourceType === "url") {
          url = cleanUrlInput(url, {
            fieldName: "URL do video",
            required: true,
          });
        } else if (file) {
          file = validateVideoFile(file);
        }
      } catch (error) {
        setFeedback(feedback, error.message || "Revise os dados da aula.", true);
        return;
      }

      if (!title || !course || !topic) {
        setFeedback(feedback, "Preencha título, curso e tópico.", true);
        return;
      }

      if (sourceType === "url" && !url) {
        setFeedback(feedback, "Informe a URL do video.", true);
        return;
      }

      if (sourceType === "upload" && !file) {
        setFeedback(feedback, "Escolha um arquivo de video.", true);
        return;
      }

      setFeedback(feedback, "Publicando vídeo aula...", false);
      if (publishButton) {
        publishButton.disabled = true;
      }

      try {
        let cardData = {
          title,
          course,
          topic,
          sourceType,
          date: todayISO(),
          captionPtText,
          captionEnText,
          captionEsText,
        };

        if (api) {
          const lesson = await api.publishLesson({
            title,
            courseTitle: course,
            topic,
            videoUrl: url,
            videoFile: file,
            captionPtText,
            captionEnText,
            captionEsText,
          });
          cardData = lessonFromApi(lesson);
        }

        lessonList.querySelectorAll(".lesson-card-empty").forEach((card) => card.remove());
        lessonList.prepend(buildLessonCard(cardData));
        setFeedback(feedback, "Vídeo aula publicada para os alunos.", false);
        pulse(publishButton);

        window.setTimeout(() => {
          publisher.hidden = true;
          resetForm();
        }, 650);
      } catch (error) {
        setFeedback(feedback, error.message || "Não foi possível publicar a aula.", true);
      } finally {
        if (publishButton) {
          publishButton.disabled = false;
        }
      }
    });

    captionEditorClose &&
      captionEditorClose.addEventListener("click", closeCaptionEditor);

    captionEditorForm &&
      captionEditorForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        if (!activeCaptionCard) {
          return;
        }

        const lessonId = activeCaptionCard.dataset.lessonId;
        let payload;

        try {
          payload = {
            captionPtText: cleanTextInput(captionEditorPt ? captionEditorPt.value : "", {
              fieldName: "legenda em portugues",
              maxLength: 20000,
              multiline: true,
            }),
            captionEnText: cleanTextInput(captionEditorEn ? captionEditorEn.value : "", {
              fieldName: "legenda em ingles",
              maxLength: 20000,
              multiline: true,
            }),
            captionEsText: cleanTextInput(captionEditorEs ? captionEditorEs.value : "", {
              fieldName: "legenda em espanhol",
              maxLength: 20000,
              multiline: true,
            }),
          };
        } catch (error) {
          setFeedback(
            captionEditorFeedback,
            error.message || "Revise o conteudo das legendas.",
            true,
          );
          return;
        }

        if (!lessonId || !api || !api.updateLessonCaptions) {
          activeCaptionCard.dataset.captionPtText = payload.captionPtText;
          activeCaptionCard.dataset.captionEnText = payload.captionEnText;
          activeCaptionCard.dataset.captionEsText = payload.captionEsText;
          setFeedback(captionEditorFeedback, "Legendas atualizadas localmente.", false);
          return;
        }

        setFeedback(captionEditorFeedback, "Salvando legendas...", false);

        try {
          const lesson = await api.updateLessonCaptions(lessonId, payload);
          activeCaptionCard.dataset.captionPtText = lesson.caption_pt_text || "";
          activeCaptionCard.dataset.captionEnText = lesson.caption_en_text || "";
          activeCaptionCard.dataset.captionEsText = lesson.caption_es_text || "";
          setFeedback(captionEditorFeedback, "Legendas salvas para os alunos.", false);
          window.setTimeout(closeCaptionEditor, 700);
        } catch (error) {
          setFeedback(
            captionEditorFeedback,
            error.message || "Nao foi possivel salvar as legendas.",
            true,
          );
        }
      });

    lessonList.addEventListener("click", async (event) => {
      const captionsButton = event.target.closest("[data-edit-captions]");

      if (captionsButton) {
        const card = captionsButton.closest(".lesson-card");
        pulse(captionsButton);
        openCaptionEditor(card);
        return;
      }

      const deleteButton = event.target.closest("[data-delete-lesson]");

      if (!deleteButton) {
        return;
      }

      const card = deleteButton.closest(".lesson-card");
      const lessonId = card && card.dataset.lessonId;

      pulse(deleteButton);
      deleteButton.disabled = true;

      try {
        if (api && lessonId) {
          await api.deleteLesson(lessonId);
        }

        if (card) {
          card.remove();
        }
        if (!lessonList.querySelector(".lesson-card:not(.lesson-card-empty)")) {
          renderTeacherLessonNotice(
            lessonList,
            "Nenhuma aula publicada",
            "Quando uma vídeo aula for publicada, ela aparecerá aqui.",
          );
        }
        setFeedback(feedback, "Vídeo aula excluída.", false);
      } catch (error) {
        deleteButton.disabled = false;
        setFeedback(feedback, error.message || "Não foi possível excluir a aula.", true);
      }
    });

    populateCourses(courseSelect, topicSelect);
    loadTeacherLessons(lessonList);
  }

  function statusMarkup(status) {
    if (status === "answered" || status === "resolved") {
      return '<span class="status answered-badge"><i class="fa-regular fa-circle-check"></i> Respondido</span>';
    }

    if (status === "in_progress") {
      return '<span class="status open"><i class="fa-regular fa-circle"></i> Em andamento</span>';
    }

    return '<span class="status open"><i class="fa-regular fa-circle"></i> Aberto</span>';
  }

  function initialsFromName(name) {
    return (name || "A").trim().charAt(0).toUpperCase();
  }

  function buildSupportCard(ticket) {
    const studentName = ticket.student?.full_name || ticket.student?.email || "Aluno";
    const firstMessage =
      (ticket.messages || []).find((message) => message.author?.role === "student") ||
      (ticket.messages || [])[0];
    const teacherMessages = (ticket.messages || []).filter(
      (message) => message.author?.role === "teacher",
    );
    const article = document.createElement("article");
    article.className = `support-card ${
      ticket.status === "answered" || ticket.status === "resolved" ? "answered" : ""
    }`.trim();
    article.dataset.ticketId = ticket.id;

    article.innerHTML = `
      <span class="avatar">${escapeHTML(initialsFromName(studentName))}</span>
      <div class="support-copy">
        <div class="support-head">
          <div>
            <h3>${escapeHTML(ticket.subject)}</h3>
            <p>${escapeHTML(studentName)} - ${escapeHTML(formatDate(ticket.created_at))}</p>
          </div>
          ${statusMarkup(ticket.status)}
        </div>
        <p class="question">${escapeHTML(firstMessage ? firstMessage.content : "")}</p>
      </div>
    `;

    const copy = article.querySelector(".support-copy");
    teacherMessages.forEach((message) => {
      const answer = document.createElement("p");
      answer.className = "teacher-answer";
      answer.innerHTML = "<strong>Resposta do professor:</strong> ";
      answer.append(document.createTextNode(message.content));
      copy.appendChild(answer);
    });

    if (ticket.status !== "answered" && ticket.status !== "resolved") {
      const form = document.createElement("form");
      form.className = "answer-form";
      form.dataset.ticketId = ticket.id;
      const inputId = `support-answer-${String(ticket.id).replace(/[^a-z0-9_-]/gi, "")}`;
      form.innerHTML = `
        <label class="sr-only" for="${escapeHTML(inputId)}">Resposta para ${escapeHTML(studentName)}</label>
        <input id="${escapeHTML(inputId)}" type="text" maxlength="2000" placeholder="Escreva sua resposta..." />
        <button type="submit">
          <i class="fa-regular fa-paper-plane"></i>
          Enviar
        </button>
      `;
      copy.appendChild(form);
    }

    return article;
  }

  async function loadSupportTickets(supportList) {
    if (!api || !supportList) {
      return;
    }

    try {
      const tickets = await api.listSupportTickets("Professor");
      supportList.replaceChildren();

      if (!tickets.length) {
        const empty = document.createElement("article");
        empty.className = "support-card answered";
        empty.innerHTML =
          '<span class="avatar">?</span><div class="support-copy"><div class="support-head"><div><h3>Nenhuma dúvida aberta</h3><p>Os chamados dos alunos aparecerão aqui.</p></div></div><p class="question">Quando um aluno enviar uma dúvida pela aula, ela entra nesta lista.</p></div>';
        supportList.appendChild(empty);
        return;
      }

      tickets.forEach((ticket) => {
        supportList.appendChild(buildSupportCard(ticket));
      });
    } catch (error) {}
  }

  function initSupportAnswers() {
    const supportList = document.querySelector(".support-list");

    if (!supportList) {
      return;
    }

    supportList.addEventListener("submit", async (event) => {
      const form = event.target.closest(".answer-form");

      if (!form) {
        return;
      }

      event.preventDefault();

      const button = form.querySelector("button");
      const input = form.querySelector("input");
      let text = input ? input.value.trim() : "";

      pulse(button);

      try {
        text = cleanTextInput(text, {
          fieldName: "resposta",
          maxLength: 2000,
          required: true,
        });
      } catch (error) {
        reportInputError(input, error.message || "Revise a resposta.");
        return;
      }

      if (api && form.dataset.ticketId) {
        try {
          button.disabled = true;
          await api.replySupportTicket(form.dataset.ticketId, text);
          await loadSupportTickets(supportList);
          return;
        } catch (error) {
          button.disabled = false;
        }
      }

      const card = form.closest(".support-card");
      const status = card && card.querySelector(".status");
      const answer = document.createElement("p");
      answer.className = "teacher-answer";
      answer.innerHTML = "<strong>Resposta do professor:</strong> ";
      answer.append(document.createTextNode(text));

      form.insertAdjacentElement("afterend", answer);
      form.remove();

      if (status) {
        status.className = "status answered-badge";
        status.innerHTML = '<i class="fa-regular fa-circle-check"></i> Respondido';
      }

      if (card) {
        card.classList.add("answered");
      }
    });

    loadSupportTickets(supportList);
  }

  function initVideoCall() {
    const button = document.querySelector("[data-call-button]");
    const intro = document.querySelector(".support-intro");

    if (!button || !intro) {
      return;
    }

    const title = intro.querySelector("h3");
    const copy = intro.querySelector("p");
    let active = false;

    button.addEventListener("click", () => {
      active = !active;
      intro.classList.toggle("call-active", active);
      button.classList.toggle("is-live", active);
      pulse(button);

      if (active) {
        if (title) {
          title.textContent = "Videochamada em andamento";
        }
        if (copy) {
          copy.textContent =
            "Sala aberta para atendimento ao vivo dos alunos em tempo real.";
        }
        button.innerHTML =
          '<i class="fa-solid fa-phone-slash"></i> Encerrar Videochamada';
        return;
      }

      if (title) {
        title.textContent = "Videochamada Complementar";
      }
      if (copy) {
        copy.textContent =
          "Agende ou inicie uma videochamada ao vivo para tirar dúvidas dos alunos em tempo real.";
      }
      button.innerHTML = '<i class="fa-solid fa-video"></i> Iniciar Videochamada';
    });
  }

  function clampPercent(value) {
    const number = Number(value);

    if (!Number.isFinite(number)) {
      return 0;
    }

    return Math.min(100, Math.max(0, Math.round(number)));
  }

  function formatGrade(value) {
    const number = Number(value);

    if (!Number.isFinite(number)) {
      return "";
    }

    return Number.isInteger(number) ? String(number) : number.toFixed(1);
  }

  function renderGradeBox(gradeBox, score) {
    if (!gradeBox) {
      return;
    }

    const label = document.createElement("span");
    label.textContent = "Nota";
    gradeBox.replaceChildren(label);

    const grade = Number(score);

    if (!Number.isFinite(grade)) {
      const pending = document.createElement("em");
      pending.textContent = "Pendente";
      gradeBox.appendChild(pending);
      return;
    }

    const value = document.createElement("strong");
    const icon = document.createElement("i");
    icon.className = "fa-solid fa-star";
    value.append(icon, document.createTextNode(` ${formatGrade(grade)}`));
    gradeBox.appendChild(value);
  }

  function updateStudentCardAssessment(card, assessment, status) {
    if (!card) {
      return;
    }

    const score = Number(assessment?.score);
    const feedback = assessment?.feedback || "";
    renderGradeBox(card.querySelector(".grade-box"), score);
    card.dataset.evaluationScore = Number.isFinite(score) ? String(score) : "";
    card.dataset.evaluationStatus = status || card.dataset.evaluationStatus || "approved";
    card.dataset.evaluationFeedback = feedback;

    let note = card.querySelector(".evaluation-note");

    if (!note) {
      note = document.createElement("p");
      note.className = "evaluation-note";
      card.querySelector(".student-copy")?.appendChild(note);
    }

    note.textContent = feedback || "Avaliacao registrada sem comentario adicional.";
  }

  function createStudentListMessage(message, isError) {
    const article = document.createElement("article");
    article.className = "student-card student-card-empty";

    const avatar = document.createElement("span");
    avatar.className = "avatar";
    avatar.textContent = isError ? "!" : "i";

    const copy = document.createElement("div");
    copy.className = "student-copy";
    const heading = document.createElement("h3");
    heading.textContent = isError ? "Nao foi possivel carregar" : "Nenhum aluno encontrado";
    const paragraph = document.createElement("p");
    paragraph.textContent = message;

    copy.append(heading, paragraph);
    article.append(avatar, copy);
    return article;
  }

  function createStudentCard(record) {
    const student = record?.student || {};
    const course = record?.course || {};
    const enrollment = record?.enrollment || {};
    const assessment = record?.assessment || null;
    const fullName =
      student.full_name ||
      [student.first_name, student.last_name].filter(Boolean).join(" ") ||
      "Aluno";
    const progress = clampPercent(enrollment.progress_percentage);

    const article = document.createElement("article");
    article.className = "student-card";
    article.dataset.studentId = student.id || "";
    article.dataset.courseId = course.id || "";
    article.dataset.evaluationScore = assessment?.score != null ? String(assessment.score) : "";
    article.dataset.evaluationStatus = assessment ? "approved" : "pending";
    article.dataset.evaluationFeedback = assessment?.feedback || "";

    const avatar = document.createElement("span");
    avatar.className = "avatar";
    avatar.textContent = fullName.trim().slice(0, 1).toUpperCase() || "A";

    const copy = document.createElement("div");
    copy.className = "student-copy";
    const name = document.createElement("h3");
    name.textContent = fullName;
    const detail = document.createElement("p");
    detail.textContent = `${student.email || "email protegido"} · ${course.title || "Curso"}`;
    copy.append(name, detail);

    if (assessment?.feedback) {
      const note = document.createElement("p");
      note.className = "evaluation-note";
      note.textContent = assessment.feedback;
      copy.appendChild(note);
    }

    const progressBox = document.createElement("div");
    progressBox.className = "progress-box";
    const progressLabel = document.createElement("span");
    progressLabel.textContent = "Progresso";
    const progressTrack = document.createElement("div");
    progressTrack.className = "progress-track";
    const progressFill = document.createElement("span");
    progressFill.style.width = `${progress}%`;
    const progressValue = document.createElement("strong");
    progressValue.textContent = `${progress}%`;
    progressTrack.appendChild(progressFill);
    progressBox.append(progressLabel, progressTrack, progressValue);

    const gradeBox = document.createElement("div");
    gradeBox.className = "grade-box";
    renderGradeBox(gradeBox, assessment?.score);

    const button = document.createElement("button");
    button.className = "outline-button";
    button.type = "button";
    button.dataset.evaluateStudent = "";
    button.textContent = "Avaliar";

    article.append(avatar, copy, progressBox, gradeBox, button);
    return article;
  }

  async function loadTeacherStudents(studentList) {
    if (!studentList || !api || !api.listTeacherStudents) {
      return;
    }

    studentList.replaceChildren(
      createStudentListMessage("Buscando matriculas, progresso e avaliacoes no MySQL.", false),
    );

    try {
      const records = await api.listTeacherStudents();
      studentList.replaceChildren();

      if (!records.length) {
        studentList.appendChild(
          createStudentListMessage("Os alunos aparecem aqui depois que se matriculam em cursos deste professor.", false),
        );
        return;
      }

      records.forEach((record) => {
        studentList.appendChild(createStudentCard(record));
      });
    } catch (error) {
      studentList.replaceChildren(
        createStudentListMessage(error.message || "Revise o login do professor e tente novamente.", true),
      );
    }
  }

  function initEvaluationDialog() {
    const dialog = document.querySelector("[data-evaluation-dialog]");
    const form = document.querySelector("[data-evaluation-form]");
    const closeButton = document.querySelector("[data-close-evaluation]");
    const title = document.querySelector("[data-evaluation-title]");
    const gradeInput = document.querySelector("[data-evaluation-grade]");
    const feedbackInput = document.querySelector("[data-evaluation-feedback]");
    const statusSelect = document.querySelector("[data-evaluation-status]");
    const message = document.querySelector("[data-evaluation-message]");
    const studentList =
      document.querySelector("[data-student-list]") || document.querySelector(".student-list");
    let activeCard = null;

    if (!dialog || !form) {
      return;
    }

    function closeDialog() {
      dialog.hidden = true;
      activeCard = null;
      setFeedback(message, "", false);
    }

    function openDialog(button) {
      activeCard = button.closest(".student-card");
      const studentName =
        activeCard?.querySelector(".student-copy h3")?.textContent.trim() || "aluno";
      const currentGrade =
        activeCard?.dataset.evaluationScore ||
        activeCard?.querySelector(".grade-box strong")?.textContent.trim() ||
        "";

      if (title) {
        title.textContent = `Avaliar ${studentName}`;
      }
      if (gradeInput) {
        gradeInput.value = String(currentGrade).replace(",", ".").match(/\d+(?:\.\d+)?/)?.[0] || "";
      }
      if (feedbackInput) {
        feedbackInput.value = activeCard?.dataset.evaluationFeedback || "";
      }
      if (statusSelect) {
        statusSelect.value = activeCard?.dataset.evaluationStatus || "approved";
      }

      dialog.hidden = false;
      pulse(button);
      gradeInput && gradeInput.focus();
    }

    studentList &&
      studentList.addEventListener("click", (event) => {
        const button = event.target.closest("[data-evaluate-student]");

        if (!button || !studentList.contains(button)) {
          return;
        }

        openDialog(button);
      });

    closeButton && closeButton.addEventListener("click", closeDialog);
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) {
        closeDialog();
      }
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      let grade = Number(gradeInput ? gradeInput.value : "");
      let feedback = feedbackInput ? feedbackInput.value.trim() : "";
      const status = statusSelect ? statusSelect.value : "approved";
      const submitButton = form.querySelector('button[type="submit"]');

      try {
        if (validation && validation.validateNumber) {
          grade = validation.validateNumber(grade, {
            fieldName: "nota",
            min: 0,
            max: 10,
          });
        }
        feedback = cleanTextInput(feedback, {
          fieldName: "feedback da avaliacao",
          maxLength: 1200,
          multiline: true,
        });
      } catch (error) {
        setFeedback(message, error.message || "Revise a avaliacao.", true);
        return;
      }

      if (!activeCard || Number.isNaN(grade) || grade < 0 || grade > 10) {
        setFeedback(message, "Informe uma nota entre 0 e 10.", true);
        return;
      }

      const courseId = Number(activeCard.dataset.courseId || 0);
      const studentId = Number(activeCard.dataset.studentId || 0);

      if (!api || !api.saveAssessment || !courseId || !studentId) {
        setFeedback(message, "Aluno ou curso nao identificado para salvar no banco.", true);
        return;
      }

      submitButton && (submitButton.disabled = true);
      setFeedback(message, "Salvando avaliacao no banco...", false);

      try {
        const saved = await api.saveAssessment({
          courseId,
          studentId,
          score: grade,
          feedback,
        });
        updateStudentCardAssessment(activeCard, saved || { score: grade, feedback }, status);
        setFeedback(message, "Avaliacao salva no MySQL.", false);
        window.setTimeout(closeDialog, 650);
      } catch (error) {
        setFeedback(message, error.message || "Nao foi possivel salvar a avaliacao.", true);
      } finally {
        submitButton && (submitButton.disabled = false);
      }
    });

    loadTeacherStudents(studentList);
  }

  document.querySelectorAll('a[href="#"]').forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      pulse(link);
    });
  });

  initLessonPublisher();
  initEvaluationDialog();
  initSupportAnswers();
  initVideoCall();
})();
