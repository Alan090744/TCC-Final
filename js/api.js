(function (window) {
  const localHosts = new Set(["localhost", "127.0.0.1", ""]);
  const hostedApiBases = {
    "frontend-production-7dd6.up.railway.app": "https://backend-production-2a453.up.railway.app/api/v1",
  };
  const API_BASE = resolveApiBase();
  const SESSION_KEY = "cpsUserSession";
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

  function readSession() {
    try {
      const session = JSON.parse(localStorage.getItem(SESSION_KEY)) || {};

      if (session.apiToken) {
        delete session.apiToken;
        writeSession(session);
      }

      return session;
    } catch (error) {
      return {};
    }
  }

  function writeSession(session) {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch (error) {}
  }

  function loginProfile(profile) {
    return profile === "Professor" || profile === "teacher" ? "professor" : "aluno";
  }

  function currentPageTarget() {
    const pageName = window.location.pathname.split("/").pop() || "site.html";

    if (!/^[a-z0-9-]+\.html$/i.test(pageName)) {
      return "";
    }

    return `${pageName}${window.location.search || ""}`;
  }

  function redirectToLogin(profile) {
    if (/\/login\.html$/i.test(window.location.pathname)) {
      return;
    }

    const params = new URLSearchParams({ perfil: loginProfile(profile) });
    const next = currentPageTarget();

    if (next && !/^login\.html/i.test(next)) {
      params.set("next", next);
    }

    window.location.replace(`login.html?${params.toString()}`);
  }

  function expireSession(profile) {
    const session = readSession();
    delete session.apiUser;
    session.isLoggedIn = false;
    writeSession(session);
    redirectToLogin(profile || session.profile || "Aluno");
  }

  function normalizeText(value) {
    return (value || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function cleanText(value, options) {
    if (validation && validation.cleanText) {
      return validation.cleanText(value, options);
    }

    return (value || "").trim();
  }

  function cleanUrl(value, options) {
    if (validation && validation.validateUrl) {
      return validation.validateUrl(value, options);
    }

    return (value || "").trim();
  }

  function cleanVideoFile(file, options) {
    if (validation && validation.validateVideoFile) {
      return validation.validateVideoFile(file, options);
    }

    return file || null;
  }

  function readResults(payload) {
    if (Array.isArray(payload)) {
      return payload;
    }

    return payload && Array.isArray(payload.results) ? payload.results : [];
  }

  async function ensureAuth(profile) {
    const session = readSession();
    const requestedProfile = profile || session.profile || "Aluno";
    const expectedRole = requestedProfile === "Professor" ? "teacher" : "student";

    if (session.isLoggedIn && (!session.apiUser || session.apiUser.role === expectedRole)) {
      return;
    }

    throw new Error("Sessao expirada. Faca login novamente.");
  }

  async function request(path, options) {
    const config = options || {};
    const headers = new Headers(config.headers || {});
    const requiresAuth = config.auth !== false;
    const body = config.body;

    if (requiresAuth) {
      await ensureAuth(config.profile);
    }

    if (body && !(body instanceof FormData) && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }

    const response = await fetch(`${API_BASE}${path}`, {
      ...config,
      credentials: "include",
      headers,
      body: body && !(body instanceof FormData) ? JSON.stringify(body) : body,
    });

    if (response.status === 401 && requiresAuth) {
      expireSession(config.profile);
      throw new Error("Sessao expirada. Faca login novamente.");
    }

    if (!response.ok) {
      let message = "Erro ao comunicar com a API.";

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

    if (response.status === 204) {
      return null;
    }

    return response.json();
  }

  async function checkProtectedVideoAccess(source, profile) {
    const response = await fetch(source, {
      cache: "no-store",
      credentials: "include",
      headers: {
        Range: "bytes=0-0",
      },
    });

    if (response.status === 401) {
      expireSession(profile);
      throw new Error("Sessao expirada. Faca login novamente.");
    }

    if (response.status === 403) {
      throw new Error("Matricule-se no curso antes de assistir a esta aula.");
    }

    if (!response.ok && response.status !== 206) {
      throw new Error("Nao foi possivel validar o acesso ao video desta aula.");
    }

    return true;
  }

  async function getCourses() {
    return readResults(await request("/learning/courses/", { auth: false }));
  }

  async function getCourseBySlug(slug) {
    return request(`/learning/courses/${encodeURIComponent(slug)}/`, {
      auth: false,
    });
  }

  async function findCourseByTitle(title) {
    const wanted = normalizeText(title);
    const courses = await getCourses();

    return courses.find((course) => normalizeText(course.title) === wanted) || null;
  }

  async function enrollCourse(slug) {
    return request(`/learning/courses/${encodeURIComponent(slug)}/enroll/`, {
      method: "POST",
      profile: "Aluno",
    });
  }

  async function listEnrollments(profile) {
    return readResults(
      await request("/learning/enrollments/", {
        profile: profile || "Aluno",
      }),
    );
  }

  async function updateLessonProgress(lessonId, payload) {
    const watchedSeconds = Math.max(0, Number(payload?.watched_seconds || 0));

    return request(`/learning/lessons/${encodeURIComponent(lessonId)}/progress/`, {
      method: "PUT",
      body: {
        watched_seconds: Number.isFinite(watchedSeconds) ? watchedSeconds : 0,
        completed: Boolean(payload?.completed),
      },
      profile: "Aluno",
    });
  }

  async function publishLesson(payload) {
    const cleanPayload = {
      courseTitle: cleanText(payload.courseTitle, {
        fieldName: "curso",
        maxLength: 120,
        required: true,
      }),
      topic: cleanText(payload.topic, {
        fieldName: "topico",
        maxLength: 120,
        required: true,
      }),
      title: cleanText(payload.title, {
        fieldName: "titulo da aula",
        maxLength: 120,
        required: true,
      }),
      description: cleanText(payload.description || "", {
        fieldName: "descricao da aula",
        maxLength: 1000,
        multiline: true,
      }),
      captionPtText: cleanText(payload.captionPtText || "", {
        fieldName: "legenda em portugues",
        maxLength: 20000,
        multiline: true,
      }),
      captionEnText: cleanText(payload.captionEnText || "", {
        fieldName: "legenda em ingles",
        maxLength: 20000,
        multiline: true,
      }),
      captionEsText: cleanText(payload.captionEsText || "", {
        fieldName: "legenda em espanhol",
        maxLength: 20000,
        multiline: true,
      }),
      videoFile: cleanVideoFile(payload.videoFile, { required: false }),
      videoUrl: "",
    };

    if (!cleanPayload.videoFile) {
      cleanPayload.videoUrl = cleanUrl(payload.videoUrl, {
        fieldName: "URL do video",
        required: true,
      });
    }

    const course = await findCourseByTitle(cleanPayload.courseTitle);

    if (!course) {
      throw new Error("Curso nao encontrado na API local.");
    }

    const form = new FormData();
    form.append("course", course.id);
    form.append("topic", cleanPayload.topic);
    form.append("title", cleanPayload.title);
    form.append("description", cleanPayload.description);
    form.append("published", "true");
    form.append("caption_pt_text", cleanPayload.captionPtText);
    form.append("caption_en_text", cleanPayload.captionEnText);
    form.append("caption_es_text", cleanPayload.captionEsText);

    if (cleanPayload.videoFile) {
      form.append("video_file", cleanPayload.videoFile);
    } else {
      form.append("video_url", cleanPayload.videoUrl);
    }

    return request("/learning/lessons/", {
      method: "POST",
      body: form,
      profile: "Professor",
    });
  }

  async function listLessons() {
    return readResults(await request("/learning/lessons/", { auth: false }));
  }

  async function listTeacherLessons() {
    return readResults(
      await request("/learning/lessons/?mine=1", {
        profile: "Professor",
      }),
    );
  }

  async function deleteLesson(lessonId) {
    return request(`/learning/lessons/${lessonId}/`, {
      method: "DELETE",
      profile: "Professor",
    });
  }

  async function updateLessonCaptions(lessonId, payload) {
    return request(`/learning/lessons/${encodeURIComponent(lessonId)}/`, {
      method: "PATCH",
      body: {
        caption_pt_text: cleanText(payload.captionPtText || "", {
          fieldName: "legenda em portugues",
          maxLength: 20000,
          multiline: true,
        }),
        caption_en_text: cleanText(payload.captionEnText || "", {
          fieldName: "legenda em ingles",
          maxLength: 20000,
          multiline: true,
        }),
        caption_es_text: cleanText(payload.captionEsText || "", {
          fieldName: "legenda em espanhol",
          maxLength: 20000,
          multiline: true,
        }),
      },
      profile: "Professor",
    });
  }

  async function generateLessonCaption(lessonId, language) {
    return request(`/learning/lessons/${encodeURIComponent(lessonId)}/captions/`, {
      method: "POST",
      body: { language },
      profile: readSession().profile || "Aluno",
    });
  }

  async function createSupportTicket(payload) {
    return request("/teaching/support-tickets/", {
      method: "POST",
      body: {
        course: payload.courseId || null,
        subject: cleanText(payload.subject, {
          fieldName: "titulo da duvida",
          maxLength: 120,
          required: true,
        }),
        content: cleanText(payload.content, {
          fieldName: "mensagem da duvida",
          maxLength: 2000,
          multiline: true,
          required: true,
        }),
      },
      profile: "Aluno",
    });
  }

  async function listSupportTickets(profile) {
    return readResults(
      await request("/teaching/support-tickets/", {
        profile: profile || readSession().profile || "Aluno",
      }),
    );
  }

  async function replySupportTicket(ticketId, content) {
    return request(`/teaching/support-tickets/${ticketId}/reply/`, {
      method: "POST",
      body: {
        content: cleanText(content, {
          fieldName: "resposta",
          maxLength: 2000,
          required: true,
        }),
      },
      profile: "Professor",
    });
  }

  async function listTeacherStudents() {
    return readResults(
      await request("/teaching/students/", {
        profile: "Professor",
      }),
    );
  }

  async function listAssessments(profile) {
    return readResults(
      await request("/teaching/assessments/", {
        profile: profile || readSession().profile || "Aluno",
      }),
    );
  }

  async function saveAssessment(payload) {
    const courseId = Number(payload?.courseId || payload?.course || 0);
    const studentId = Number(payload?.studentId || payload?.student || 0);
    let score = Number(payload?.score);

    if (validation && validation.validateNumber) {
      score = validation.validateNumber(score, {
        fieldName: "nota",
        min: 0,
        max: 10,
      });
    }

    if (!Number.isFinite(courseId) || courseId <= 0 || !Number.isFinite(studentId) || studentId <= 0) {
      throw new Error("Aluno ou curso nao identificado para salvar a avaliacao.");
    }

    return request("/teaching/assessments/", {
      method: "POST",
      body: {
        course: courseId,
        student: studentId,
        score,
        status: cleanText(payload?.status || "", {
          fieldName: "status da avaliacao",
          maxLength: 30,
        }),
        feedback: cleanText(payload?.feedback || "", {
          fieldName: "feedback da avaliacao",
          maxLength: 1200,
          multiline: true,
        }),
      },
      profile: "Professor",
    });
  }

  window.CPSApi = Object.freeze({
    API_BASE,
    createSupportTicket,
    deleteLesson,
    enrollCourse,
    findCourseByTitle,
    checkProtectedVideoAccess,
    getCourseBySlug,
    getCourses,
    listAssessments,
    listEnrollments,
    listSupportTickets,
    listLessons,
    listTeacherLessons,
    listTeacherStudents,
    normalizeText,
    publishLesson,
    readResults,
    replySupportTicket,
    saveAssessment,
    generateLessonCaption,
    updateLessonCaptions,
    updateLessonProgress,
  });
})(window);
