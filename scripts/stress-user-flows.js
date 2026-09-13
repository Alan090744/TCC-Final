const fs = require("fs/promises");
const path = require("path");
const { performance } = require("perf_hooks");

const defaults = {
  apiBase: process.env.CPS_API_BASE || "http://127.0.0.1:8020/api/v1",
  frontendUrl: process.env.CPS_FRONTEND_URL || "http://127.0.0.1:5520/html/site.html",
  users: 1000,
  durationSeconds: 20,
  rampSeconds: 8,
  timeoutMs: 20000,
  thinkMs: 250,
  publishLimit: 3,
  supportLimit: 80,
  replyLimit: 80,
  assessmentLimit: 40,
  progressLimit: 150,
  seedTickets: 25,
  includeVideo: true,
  includePublishing: true,
};

const teacherCredentials = {
  email: process.env.CPS_TEACHER_EMAIL || "professor.cps@etec.sp.gov.br",
  password: process.env.CPS_TEACHER_PASSWORD || "etec2026",
};

const studentCredentials = {
  email: process.env.CPS_STUDENT_EMAIL || "aluno.cps@etec.sp.gov.br",
  password: process.env.CPS_STUDENT_PASSWORD || "2026",
};

function parseArgs(argv) {
  const config = { ...defaults };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = argv[index + 1];

    if (arg === "--users" && next) {
      config.users = Number(next);
      index += 1;
    } else if (arg === "--duration" && next) {
      config.durationSeconds = Number(next);
      index += 1;
    } else if (arg === "--ramp" && next) {
      config.rampSeconds = Number(next);
      index += 1;
    } else if (arg === "--timeout" && next) {
      config.timeoutMs = Number(next);
      index += 1;
    } else if (arg === "--think" && next) {
      config.thinkMs = Number(next);
      index += 1;
    } else if (arg === "--publish-limit" && next) {
      config.publishLimit = Number(next);
      index += 1;
    } else if (arg === "--support-limit" && next) {
      config.supportLimit = Number(next);
      index += 1;
    } else if (arg === "--reply-limit" && next) {
      config.replyLimit = Number(next);
      index += 1;
    } else if (arg === "--assessment-limit" && next) {
      config.assessmentLimit = Number(next);
      index += 1;
    } else if (arg === "--progress-limit" && next) {
      config.progressLimit = Number(next);
      index += 1;
    } else if (arg === "--seed-tickets" && next) {
      config.seedTickets = Number(next);
      index += 1;
    } else if (arg === "--api-base" && next) {
      config.apiBase = next.replace(/\/+$/, "");
      index += 1;
    } else if (arg === "--frontend-url" && next) {
      config.frontendUrl = next;
      index += 1;
    } else if (arg === "--no-video") {
      config.includeVideo = false;
    } else if (arg === "--no-publishing") {
      config.includePublishing = false;
    } else if (arg === "--help") {
      printHelp();
      process.exit(0);
    }
  }

  const numericFields = [
    ["users", 1],
    ["durationSeconds", 1],
    ["rampSeconds", 0],
    ["timeoutMs", 1000],
    ["thinkMs", 0],
    ["publishLimit", 0],
    ["supportLimit", 0],
    ["replyLimit", 0],
    ["assessmentLimit", 0],
    ["progressLimit", 0],
    ["seedTickets", 0],
  ];

  for (const [field, min] of numericFields) {
    if (!Number.isFinite(config[field]) || config[field] < min) {
      throw new Error(`--${field} deve ser maior ou igual a ${min}.`);
    }

    config[field] = Math.floor(config[field]);
  }

  return config;
}

function printHelp() {
  console.log(`Uso:
  npm.cmd run stress:flows
  npm.cmd run stress:flows -- --users 1000 --duration 20 --ramp 8

Opcoes:
  --users NUM              Usuarios virtuais simultaneos. Padrao: 1000
  --duration SEG           Duracao da carga sustentada. Padrao: 20
  --ramp SEG               Tempo de entrada gradual dos usuarios. Padrao: 8
  --timeout MS             Timeout por request. Padrao: 20000
  --think MS               Pausa entre acoes de cada usuario. Padrao: 250
  --publish-limit NUM      Maximo de publicacoes reais de video. Padrao: 3
  --support-limit NUM      Maximo de duvidas criadas. Padrao: 80
  --reply-limit NUM        Maximo de respostas de professor. Padrao: 80
  --assessment-limit NUM   Maximo de avaliacoes salvas. Padrao: 40
  --progress-limit NUM     Maximo de atualizacoes de progresso. Padrao: 150
  --seed-tickets NUM       Duvidas preparadas antes da carga. Padrao: 25
  --no-video               Remove streaming de video do mix
  --no-publishing          Remove upload/publicacao de video do mix
  --api-base URL           Base da API. Padrao: http://127.0.0.1:8020/api/v1
  --frontend-url URL       URL do frontend para healthcheck.`);
}

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function frontendOrigin(config) {
  return new URL(config.frontendUrl).origin;
}

function percentile(values, percent) {
  if (values.length === 0) {
    return 0;
  }

  const index = Math.ceil((percent / 100) * values.length) - 1;
  return values[Math.min(Math.max(index, 0), values.length - 1)];
}

function createQuota(limit) {
  let used = 0;

  return {
    limit,
    used: () => used,
    tryTake: () => {
      if (used >= limit) {
        return false;
      }

      used += 1;
      return true;
    },
  };
}

async function runLimited(items, limit, task) {
  let cursor = 0;
  const workerCount = Math.min(Math.max(1, limit), items.length);

  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < items.length) {
        const item = items[cursor];
        cursor += 1;
        await task(item);
      }
    }),
  );
}

function createMetrics() {
  return {
    startedAt: new Date().toISOString(),
    requests: [],
    statuses: new Map(),
    errors: new Map(),
    endpoints: new Map(),
    counters: new Map(),
  };
}

function increment(metrics, name, amount = 1) {
  metrics.counters.set(name, (metrics.counters.get(name) || 0) + amount);
}

function endpointStats(metrics, label) {
  if (!metrics.endpoints.has(label)) {
    metrics.endpoints.set(label, {
      total: 0,
      ok: 0,
      failed: 0,
      latencies: [],
    });
  }

  return metrics.endpoints.get(label);
}

function record(metrics, result) {
  metrics.requests.push(result);

  if (result.status) {
    metrics.statuses.set(result.status, (metrics.statuses.get(result.status) || 0) + 1);
  }

  if (result.error) {
    metrics.errors.set(result.error, (metrics.errors.get(result.error) || 0) + 1);
  }

  const endpoint = endpointStats(metrics, result.label);
  endpoint.total += 1;
  endpoint.latencies.push(result.ms);

  if (result.ok) {
    endpoint.ok += 1;
  } else {
    endpoint.failed += 1;
  }
}

function errorKey(error) {
  const name = error.name || "FetchError";
  const code = error.cause?.code || error.code || "";
  const message = error.cause?.message || error.message || "";

  if (code) {
    return `${name}:${code}`;
  }

  if (message) {
    return `${name}:${message.slice(0, 80)}`;
  }

  return name;
}

async function timedFetch(metrics, label, url, options = {}) {
  const start = performance.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs || defaults.timeoutMs);

  try {
    const response = await fetch(url, {
      method: options.method || "GET",
      headers: options.headers,
      body: options.body,
      signal: controller.signal,
    });
    const ms = performance.now() - start;
    const ok = response.status >= 200 && response.status < 400;
    record(metrics, {
      label,
      ok,
      status: response.status,
      ms,
    });

    return response;
  } catch (error) {
    const ms = performance.now() - start;
    record(metrics, {
      label,
      ok: false,
      status: 0,
      error: errorKey(error),
      ms,
    });
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function readPayload(response) {
  const contentType = response.headers.get("content-type") || "";
  const text = await response.text();

  if (text === "") {
    return null;
  }

  if (contentType.includes("application/json")) {
    return JSON.parse(text);
  }

  return text;
}

function setCookieHeaders(headers) {
  if (typeof headers.getSetCookie === "function") {
    return headers.getSetCookie();
  }

  const value = headers.get("set-cookie");
  return value ? value.split(/,(?=\s*[^;,]+=)/) : [];
}

function createCookieJar() {
  const cookies = new Map();

  return {
    apply(headers) {
      if (cookies.size) {
        headers.set(
          "Cookie",
          Array.from(cookies.entries())
            .map(([name, value]) => `${name}=${value}`)
            .join("; "),
        );
      }
    },
    store(response) {
      setCookieHeaders(response.headers).forEach((header) => {
        const [pair] = header.split(";");
        const separator = pair.indexOf("=");

        if (separator > 0) {
          cookies.set(pair.slice(0, separator).trim(), pair.slice(separator + 1).trim());
        }
      });
    },
    header() {
      return Array.from(cookies.entries())
        .map(([name, value]) => `${name}=${value}`)
        .join("; ");
    },
  };
}

async function apiRequest(config, metrics, label, pathname, options = {}) {
  const headers = new Headers(options.headers || {});

  if (!headers.has("Origin")) {
    headers.set("Origin", frontendOrigin(config));
  }

  if (options.cookieJar) {
    options.cookieJar.apply(headers);
  }

  let body = options.body;

  if (body && !(body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(body);
  }

  const response = await timedFetch(metrics, label, `${config.apiBase}${pathname}`, {
    method: options.method || "GET",
    headers,
    body,
    timeoutMs: config.timeoutMs,
  });
  options.cookieJar?.store(response);
  const payload = await readPayload(response);

  if (!response.ok) {
    const detail = payload?.detail || payload?.non_field_errors?.join(" ") || JSON.stringify(payload);
    throw new Error(`${label} falhou com HTTP ${response.status}: ${detail}`);
  }

  return payload;
}

async function login(config, metrics, credentials, expectedRole) {
  const cookieJar = createCookieJar();
  const session = await apiRequest(config, metrics, "login", "/auth/login/", {
    method: "POST",
    cookieJar,
    body: credentials,
  });

  if (session.token || !cookieJar.header().includes("cps_auth_token=") || session.user?.role !== expectedRole) {
    throw new Error(`Login invalido para ${credentials.email}.`);
  }

  session.cookieJar = cookieJar;
  return session;
}

function frontendPage(config, page) {
  return new URL(page, config.frontendUrl).toString();
}

async function cleanupStressLessons(config, metrics, teacher) {
  const lessons = await apiRequest(config, metrics, "setup_list_lessons", "/learning/lessons/?mine=1", {
    cookieJar: teacher.cookieJar,
  });
  const generatedLessons = (lessons.results || []).filter((lesson) => {
    const title = String(lesson.title || "");
    return title.startsWith("Stress video base ") || title.startsWith("Stress atividade ");
  });

  for (const lesson of generatedLessons) {
    await apiRequest(config, metrics, "setup_delete_lesson", `/learning/lessons/${lesson.id}/`, {
      method: "DELETE",
      cookieJar: teacher.cookieJar,
    });
  }
}

async function cleanupStressTickets(config, metrics, teacher) {
  const ticketIds = [];

  for (let page = 1; page <= 80; page += 1) {
    const tickets = await apiRequest(
      config,
      metrics,
      "setup_list_support_tickets",
      `/teaching/support-tickets/?limit=100&page=${page}`,
      { cookieJar: teacher.cookieJar },
    );
    const results = tickets.results || [];

    for (const ticket of results) {
      if (String(ticket.subject || "").startsWith("Stress duvida ")) {
        ticketIds.push(Number(ticket.id));
      }
    }

    if (results.length < 100) {
      break;
    }
  }

  await runLimited(ticketIds.filter(Boolean), 12, (ticketId) =>
    apiRequest(config, metrics, "setup_delete_support_ticket", `/teaching/support-tickets/${ticketId}/`, {
      method: "DELETE",
      cookieJar: teacher.cookieJar,
    }),
  );

  return ticketIds.length;
}

async function cleanupStressAssessments(config, metrics, teacher) {
  const assessments = await apiRequest(config, metrics, "setup_list_assessments", "/teaching/assessments/", {
    cookieJar: teacher.cookieJar,
  });
  const generatedAssessments = (assessments.results || []).filter((assessment) =>
    String(assessment.feedback || "").startsWith("Feedback de stress "),
  );

  await runLimited(generatedAssessments, 8, (assessment) =>
    apiRequest(config, metrics, "setup_delete_assessment", `/teaching/assessments/${assessment.id}/`, {
      method: "DELETE",
      cookieJar: teacher.cookieJar,
    }),
  );

  return generatedAssessments.length;
}

async function cleanupStressArtifacts(config, metrics, teacher) {
  await cleanupStressLessons(config, metrics, teacher);
  const tickets = await cleanupStressTickets(config, metrics, teacher);
  const assessments = await cleanupStressAssessments(config, metrics, teacher);
  return { tickets, assessments };
}

async function createSupportTicket(config, metrics, context, label, contentPrefix) {
  const ticket = await apiRequest(config, metrics, label, "/teaching/support-tickets/", {
    method: "POST",
    cookieJar: context.student.cookieJar,
    body: {
      course: context.course.id,
      subject: `Stress duvida ${context.runId}`,
      content: `${contentPrefix} ${new Date().toISOString()}`,
    },
  });

  if (ticket?.id) {
    const ticketId = Number(ticket.id);
    context.ticketIds.push(ticketId);
    context.pendingReplyTicketIds.push(ticketId);
  }

  return ticket;
}

async function uploadVideoLesson(config, metrics, context, title, label) {
  const form = new FormData();

  form.append("course", String(context.course.id));
  form.append("topic", "Stress");
  form.append("title", title);
  form.append("description", "Aula publicada automaticamente durante teste de stress.");
  form.append("published", "true");
  form.append("caption_pt_text", "Legenda curta para validar aula publicada em carga.");
  form.append("caption_en_text", "Short caption for load testing.");
  form.append("caption_es_text", "Subtitulo corto para prueba de carga.");
  form.append("video_file", new Blob([context.videoBuffer], { type: "video/mp4" }), "stress-video.mp4");

  return apiRequest(config, metrics, label, "/learning/lessons/", {
    method: "POST",
    cookieJar: context.teacher.cookieJar,
    body: form,
  });
}

function findLessonById(courseDetail, lessonId) {
  const lessons = (courseDetail.modules || []).flatMap((module) => module.lessons || []);
  return lessons.find((lesson) => Number(lesson.id) === Number(lessonId));
}

async function prepareScenario(config, metrics) {
  const frontend = await timedFetch(metrics, "setup_frontend_health", config.frontendUrl, {
    timeoutMs: config.timeoutMs,
  });

  if (!frontend.ok) {
    throw new Error(`Frontend nao respondeu: HTTP ${frontend.status}.`);
  }

  const [teacher, student] = await Promise.all([
    login(config, metrics, teacherCredentials, "teacher"),
    login(config, metrics, studentCredentials, "student"),
  ]);
  const courses = await apiRequest(config, metrics, "setup_courses", "/learning/courses/");
  const course = courses.results?.find((item) => item.title === "HTML & CSS Completo") || courses.results?.[0];

  if (!course) {
    throw new Error("Nenhum curso publicado encontrado.");
  }

  for (const item of courses.results || []) {
    await apiRequest(config, metrics, "setup_enroll", `/learning/courses/${encodeURIComponent(item.slug)}/enroll/`, {
      method: "POST",
      cookieJar: student.cookieJar,
    });
  }

  const videoPath = path.join(__dirname, "..", "videos", "lua-1-web.mp4");
  const videoBuffer = await fs.readFile(videoPath);
  const runId = new Date().toISOString().replace(/[:.]/g, "-");
  const context = {
    runId,
    teacher,
    student,
    course,
    courses: courses.results || [course],
    lesson: null,
    lessons: [],
    ticketIds: [],
    pendingReplyTicketIds: [],
    videoBuffer,
    quotas: {
      publish: createQuota(config.publishLimit),
      support: createQuota(config.supportLimit),
      reply: createQuota(config.replyLimit),
      assessment: createQuota(config.assessmentLimit),
      progress: createQuota(config.progressLimit),
    },
  };

  await cleanupStressArtifacts(config, metrics, teacher);

  if (config.includeVideo) {
    const lesson = await uploadVideoLesson(config, metrics, context, `Stress video base ${runId}`, "setup_create_video");
    const courseDetail = await apiRequest(
      config,
      metrics,
      "setup_course_detail",
      `/learning/courses/${encodeURIComponent(course.slug)}/`,
      { cookieJar: student.cookieJar },
    );
    context.lesson = findLessonById(courseDetail, lesson.id) || lesson;
    context.lessons = (courseDetail.modules || [])
      .flatMap((module) => module.lessons || [])
      .filter((item) => item?.id);
  }

  for (let index = 0; index < config.seedTickets; index += 1) {
    await createSupportTicket(config, metrics, context, "setup_create_support_ticket", "Duvida preparada para resposta em stress.");
  }

  return context;
}

function chooseAction(config, context) {
  const value = Math.random();

  if (config.includeVideo && context.lesson?.video_source_url && value < 0.12) {
    return "student_watch_video";
  }

  if (value < 0.24) {
    return "frontend_explore";
  }

  if (value < 0.48) {
    return "student_course_detail";
  }

  if (value < 0.68) {
    return "student_courses";
  }

  if (value < 0.78) {
    return "student_me";
  }

  if (value < 0.83) {
    return "student_open_question";
  }

  if (value < 0.87) {
    return "teacher_reply_question";
  }

  if (value < 0.91) {
    return "student_update_progress";
  }

  if (value < 0.94) {
    return "teacher_assess_student";
  }

  if (config.includePublishing && value < 0.955) {
    return "teacher_publish_activity";
  }

  if (value < 0.98) {
    return "teacher_list_students";
  }

  return "teacher_list_questions";
}

async function studentWatchVideo(config, metrics, context) {
  const videoUrl = new URL(context.lesson.video_source_url);
  const start = Math.floor(Math.random() * 50000);
  const end = start + 65535;

  const response = await timedFetch(metrics, "student_watch_video_range", videoUrl.toString(), {
    headers: {
      Cookie: context.student.cookieJar.header(),
      Origin: frontendOrigin(config),
      Range: `bytes=${start}-${end}`,
    },
    timeoutMs: config.timeoutMs,
  });

  await response.arrayBuffer();

  if (response.status !== 206 && response.status !== 200) {
    throw new Error(`Video protegido respondeu HTTP ${response.status}.`);
  }
}

async function frontendExplore(config, metrics) {
  const pages = [
    "site.html",
    "pagina2.html",
    "pagina3.html",
    "login.html",
    "professor.html",
    "professor-suporte.html",
    "professor-avaliar.html",
  ];
  const page = pages[Math.floor(Math.random() * pages.length)];
  const response = await timedFetch(metrics, "frontend_explore", frontendPage(config, page), {
    timeoutMs: config.timeoutMs,
  });

  await response.text();

  if (!response.ok) {
    throw new Error(`Frontend respondeu HTTP ${response.status}.`);
  }
}

async function runAction(config, metrics, context, action) {
  if (action === "student_watch_video") {
    await studentWatchVideo(config, metrics, context);
    increment(metrics, "videos_assistidos");
    return;
  }

  if (action === "frontend_explore") {
    await frontendExplore(config, metrics);
    increment(metrics, "paginas_frontend_abertas");
    return;
  }

  if (action === "student_course_detail") {
    await apiRequest(
      config,
      metrics,
      "student_course_detail",
      `/learning/courses/${encodeURIComponent(context.course.slug)}/`,
      { cookieJar: context.student.cookieJar },
    );
    return;
  }

  if (action === "student_courses") {
    await apiRequest(config, metrics, "student_courses", "/learning/courses/", {
      cookieJar: context.student.cookieJar,
    });
    return;
  }

  if (action === "student_me") {
    await apiRequest(config, metrics, "student_me", "/auth/me/", {
      cookieJar: context.student.cookieJar,
    });
    return;
  }

  if (action === "student_open_question") {
    if (!context.quotas.support.tryTake()) {
      await apiRequest(config, metrics, "student_support_list", "/teaching/support-tickets/?limit=40", {
        cookieJar: context.student.cookieJar,
      });
      return;
    }

    await createSupportTicket(
      config,
      metrics,
      context,
      "student_open_question",
      "Aluno criou duvida durante stress.",
    );
    increment(metrics, "duvidas_criadas");
    return;
  }

  if (action === "teacher_reply_question") {
    if (!context.quotas.reply.tryTake() || context.pendingReplyTicketIds.length === 0) {
      await apiRequest(config, metrics, "teacher_list_questions", "/teaching/support-tickets/?limit=40", {
        cookieJar: context.teacher.cookieJar,
      });
      return;
    }

    const ticketId = context.pendingReplyTicketIds.shift();
    await apiRequest(config, metrics, "teacher_reply_question", `/teaching/support-tickets/${ticketId}/reply/`, {
      method: "POST",
      cookieJar: context.teacher.cookieJar,
      body: {
        content: `Resposta do professor durante stress ${new Date().toISOString()}`,
      },
    });
    increment(metrics, "duvidas_respondidas");
    return;
  }

  if (action === "teacher_assess_student") {
    if (!context.quotas.assessment.tryTake()) {
      await apiRequest(config, metrics, "teacher_list_students", "/teaching/students/", {
        cookieJar: context.teacher.cookieJar,
      });
      return;
    }

    const assessmentCourse = context.courses[Math.floor(Math.random() * context.courses.length)] || context.course;
    const score = Number((6 + Math.random() * 4).toFixed(1));
    await apiRequest(config, metrics, "teacher_assess_student", "/teaching/assessments/", {
      method: "POST",
      cookieJar: context.teacher.cookieJar,
      body: {
        course: assessmentCourse.id,
        student: context.student.user.id,
        score,
        feedback: `Feedback de stress com nota ${score}.`,
      },
    });
    increment(metrics, "avaliacoes_salvas");
    return;
  }

  if (action === "student_update_progress") {
    if (!context.quotas.progress.tryTake() || context.lessons.length === 0) {
      await apiRequest(config, metrics, "student_me", "/auth/me/", {
        cookieJar: context.student.cookieJar,
      });
      return;
    }

    const lesson = context.lessons[Math.floor(Math.random() * context.lessons.length)];
    await apiRequest(config, metrics, "student_update_progress", `/learning/lessons/${lesson.id}/progress/`, {
      method: "PUT",
      cookieJar: context.student.cookieJar,
      body: {
        watched_seconds: Math.floor(15 + Math.random() * 900),
        completed: Math.random() > 0.72,
      },
    });
    increment(metrics, "progressos_salvos");
    return;
  }

  if (action === "teacher_publish_activity") {
    if (!context.quotas.publish.tryTake()) {
      await apiRequest(config, metrics, "teacher_lessons_list", "/learning/lessons/?mine=1", {
        cookieJar: context.teacher.cookieJar,
      });
      return;
    }

    const count = context.quotas.publish.used();
    const lesson = await uploadVideoLesson(
      config,
      metrics,
      context,
      `Stress atividade ${context.runId} ${String(count).padStart(2, "0")}`,
      "teacher_publish_activity",
    );
    context.lessons.push(lesson);
    increment(metrics, "aulas_publicadas");
    return;
  }

  if (action === "teacher_list_students") {
    await apiRequest(config, metrics, "teacher_list_students", "/teaching/students/", {
      cookieJar: context.teacher.cookieJar,
    });
    return;
  }

  await apiRequest(config, metrics, "teacher_list_questions", "/teaching/support-tickets/?limit=40", {
    cookieJar: context.teacher.cookieJar,
  });
}

async function worker(config, metrics, context, index, endTime) {
  const rampDelay = config.users > 1 ? Math.floor((config.rampSeconds * 1000 * index) / config.users) : 0;
  await delay(rampDelay);

  while (performance.now() < endTime) {
    const action = chooseAction(config, context);

    try {
      await runAction(config, metrics, context, action);
    } catch (error) {
      increment(metrics, `falha_${action}`);

      if (performance.now() >= endTime) {
        break;
      }
    }

    if (config.thinkMs > 0) {
      await delay(config.thinkMs);
    }
  }
}

function summarize(metrics, elapsedSeconds, config, context) {
  const latencies = metrics.requests.map((item) => item.ms).sort((a, b) => a - b);
  const total = metrics.requests.length;
  const ok = metrics.requests.filter((item) => item.ok).length;
  const failed = total - ok;
  const avg = latencies.length ? latencies.reduce((sum, value) => sum + value, 0) / latencies.length : 0;
  const byEndpoint = [...metrics.endpoints.entries()].map(([label, data]) => {
    const sorted = [...data.latencies].sort((a, b) => a - b);
    return {
      label,
      total: data.total,
      ok: data.ok,
      failed: data.failed,
      p95: percentile(sorted, 95),
      avg: sorted.length ? sorted.reduce((sum, value) => sum + value, 0) / sorted.length : 0,
    };
  });

  return {
    users: config.users,
    durationSeconds: config.durationSeconds,
    rampSeconds: config.rampSeconds,
    timeoutMs: config.timeoutMs,
    publishLimit: config.publishLimit,
    supportLimit: config.supportLimit,
    replyLimit: config.replyLimit,
    assessmentLimit: config.assessmentLimit,
    progressLimit: config.progressLimit,
    elapsedSeconds,
    total,
    ok,
    failed,
    successRate: total ? (ok / total) * 100 : 0,
    requestsPerSecond: elapsedSeconds ? total / elapsedSeconds : 0,
    latencyMs: {
      min: latencies[0] || 0,
      avg,
      p50: percentile(latencies, 50),
      p90: percentile(latencies, 90),
      p95: percentile(latencies, 95),
      p99: percentile(latencies, 99),
      max: latencies[latencies.length - 1] || 0,
    },
    statuses: Object.fromEntries(metrics.statuses),
    errors: Object.fromEntries(metrics.errors),
    counters: Object.fromEntries(metrics.counters),
    generated: {
      ticketsInMemory: context.ticketIds.length,
      publishedVideos: context.quotas.publish.used(),
      supportQuestions: context.quotas.support.used(),
      replies: context.quotas.reply.used(),
      assessments: context.quotas.assessment.used(),
      progressUpdates: context.quotas.progress.used(),
    },
    endpoints: byEndpoint,
  };
}

function printSummary(summary) {
  console.log("");
  console.log("Stress CPS Academy - fluxo completo");
  console.log("-----------------------------------");
  console.log(`Usuarios virtuais: ${summary.users}`);
  console.log(`Duracao configurada: ${summary.durationSeconds}s + ramp ${summary.rampSeconds}s`);
  console.log(`Tempo real: ${summary.elapsedSeconds.toFixed(1)}s`);
  console.log(`Requests totais: ${summary.total}`);
  console.log(`Sucesso: ${summary.ok} (${summary.successRate.toFixed(1)}%)`);
  console.log(`Falhas/timeouts: ${summary.failed}`);
  console.log(`Throughput: ${summary.requestsPerSecond.toFixed(2)} req/s`);
  console.log(
    `Latencia geral: avg ${summary.latencyMs.avg.toFixed(0)}ms | p50 ${summary.latencyMs.p50.toFixed(
      0,
    )}ms | p95 ${summary.latencyMs.p95.toFixed(0)}ms | p99 ${summary.latencyMs.p99.toFixed(
      0,
    )}ms | max ${summary.latencyMs.max.toFixed(0)}ms`,
  );
  console.log(`Status HTTP: ${JSON.stringify(summary.statuses)}`);
  console.log(`Erros: ${JSON.stringify(summary.errors)}`);
  console.log(`Acoes concluídas: ${JSON.stringify(summary.counters)}`);
  console.log(`Gerado no cenario: ${JSON.stringify(summary.generated)}`);

  console.log("");
  console.log("Por endpoint:");

  for (const endpoint of summary.endpoints.sort((a, b) => b.total - a.total)) {
    console.log(
      `- ${endpoint.label}: total ${endpoint.total}, ok ${endpoint.ok}, falhas ${endpoint.failed}, avg ${endpoint.avg.toFixed(
        0,
      )}ms, p95 ${endpoint.p95.toFixed(0)}ms`,
    );
  }
}

async function main() {
  const config = parseArgs(process.argv.slice(2));
  const setupMetrics = createMetrics();
  let context = null;

  console.log(`Preparando stress em ${config.apiBase} com ${config.users} usuarios virtuais...`);
  try {
    const setupStart = performance.now();
    context = await prepareScenario(config, setupMetrics);
    const setupMs = performance.now() - setupStart;
    console.log(`Cenario pronto em ${setupMs.toFixed(0)}ms. Iniciando carga completa...`);

    const metrics = createMetrics();
    const start = performance.now();
    const endTime = start + (config.rampSeconds + config.durationSeconds) * 1000;

    await Promise.all(
      Array.from({ length: config.users }, (_, index) => worker(config, metrics, context, index, endTime)),
    );

    const elapsedSeconds = (performance.now() - start) / 1000;
    const summary = summarize(metrics, elapsedSeconds, config, context);
    printSummary(summary);

    if (summary.successRate < 95 || summary.latencyMs.p95 > config.timeoutMs * 0.9) {
      process.exitCode = 1;
    }
  } finally {
    if (context?.teacher) {
      try {
        await delay(Math.min(5000, Math.floor(config.timeoutMs / 2)));
        const cleanupMetrics = createMetrics();
        const removed = await cleanupStressArtifacts(config, cleanupMetrics, context.teacher);
        console.log(
          `Limpeza de stress: ${removed.tickets} duvidas, ${removed.assessments} avaliacoes e aulas de teste removidas.`,
        );
      } catch (error) {
        console.warn(`Aviso: limpeza final de stress falhou: ${error.message}`);
      }
    }
  }
}

main().catch((error) => {
  console.error(`ERRO: ${error.message}`);
  process.exitCode = 1;
});
