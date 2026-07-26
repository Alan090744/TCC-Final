(function (window) {
  const localHosts = new Set(["localhost", "127.0.0.1", ""]);
  const API_BASE =
    window.CPS_API_BASE ||
    (localHosts.has(window.location.hostname)
      ? "http://127.0.0.1:8020/api/v1"
      : `${window.location.origin}/api/v1`);
  const SESSION_KEY = "cpsUserSession";

  function readSession() {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY)) || {};
    } catch (error) {
      return {};
    }
  }

  function writeSession(session) {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch (error) {}
  }

  function normalizeText(value) {
    return (value || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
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

    if (session.apiToken && (!session.apiUser || session.apiUser.role === expectedRole)) {
      return session.apiToken;
    }

    throw new Error("Sessao expirada. Faca login novamente.");
  }

  async function request(path, options) {
    const config = options || {};
    const headers = new Headers(config.headers || {});
    const requiresAuth = config.auth !== false;
    const body = config.body;

    if (requiresAuth) {
      headers.set("Authorization", `Token ${await ensureAuth(config.profile)}`);
    }

    if (body && !(body instanceof FormData) && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }

    const response = await fetch(`${API_BASE}${path}`, {
      ...config,
      headers,
      body: body && !(body instanceof FormData) ? JSON.stringify(body) : body,
    });

    if (response.status === 401 && requiresAuth) {
      const session = readSession();
      delete session.apiToken;
      delete session.apiUser;
      writeSession(session);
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
    return request(`/learning/lessons/${encodeURIComponent(lessonId)}/progress/`, {
      method: "PUT",
      body: payload,
      profile: "Aluno",
    });
  }

  async function publishLesson(payload) {
    const course = await findCourseByTitle(payload.courseTitle);

    if (!course) {
      throw new Error("Curso nao encontrado na API local.");
    }

    const form = new FormData();
    form.append("course", course.id);
    form.append("topic", payload.topic);
    form.append("title", payload.title);
    form.append("description", payload.description || "");
    form.append("published", "true");
    form.append("caption_pt_text", payload.captionPtText || "");
    form.append("caption_en_text", payload.captionEnText || "");
    form.append("caption_es_text", payload.captionEsText || "");

    if (payload.videoFile) {
      form.append("video_file", payload.videoFile);
    } else {
      form.append("video_url", payload.videoUrl);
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
        caption_pt_text: payload.captionPtText || "",
        caption_en_text: payload.captionEnText || "",
        caption_es_text: payload.captionEsText || "",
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
        subject: payload.subject,
        content: payload.content,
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
      body: { content },
      profile: "Professor",
    });
  }

  window.CPSApi = Object.freeze({
    API_BASE,
    createSupportTicket,
    deleteLesson,
    enrollCourse,
    findCourseByTitle,
    getCourseBySlug,
    getCourses,
    listEnrollments,
    listSupportTickets,
    listLessons,
    listTeacherLessons,
    normalizeText,
    publishLesson,
    readResults,
    replySupportTicket,
    generateLessonCaption,
    updateLessonCaptions,
    updateLessonProgress,
  });
})(window);
