const fs = require("fs/promises");
const path = require("path");
const { performance } = require("perf_hooks");

const defaults = {
  apiBase: process.env.CPS_API_BASE || "http://127.0.0.1:8020/api/v1",
  frontendUrl: process.env.CPS_FRONTEND_URL || "http://127.0.0.1:5520/html/site.html",
  users: 500,
  durationSeconds: 20,
  rampSeconds: 8,
  timeoutMs: 15000,
  thinkMs: 250,
  includeVideo: true,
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
    } else if (arg === "--api-base" && next) {
      config.apiBase = next.replace(/\/+$/, "");
      index += 1;
    } else if (arg === "--frontend-url" && next) {
      config.frontendUrl = next;
      index += 1;
    } else if (arg === "--no-video") {
      config.includeVideo = false;
    } else if (arg === "--help") {
      printHelp();
      process.exit(0);
    }
  }

  if (!Number.isFinite(config.users) || config.users < 1) {
    throw new Error("--users deve ser maior que zero.");
  }

  if (!Number.isFinite(config.durationSeconds) || config.durationSeconds < 1) {
    throw new Error("--duration deve ser maior que zero.");
  }

  if (!Number.isFinite(config.rampSeconds) || config.rampSeconds < 0) {
    throw new Error("--ramp nao pode ser negativo.");
  }

  if (!Number.isFinite(config.timeoutMs) || config.timeoutMs < 1000) {
    throw new Error("--timeout deve ser no minimo 1000 ms.");
  }

  if (!Number.isFinite(config.thinkMs) || config.thinkMs < 0) {
    throw new Error("--think nao pode ser negativo.");
  }

  config.users = Math.floor(config.users);
  config.durationSeconds = Math.floor(config.durationSeconds);
  config.rampSeconds = Math.floor(config.rampSeconds);
  config.timeoutMs = Math.floor(config.timeoutMs);
  config.thinkMs = Math.floor(config.thinkMs);

  return config;
}

function printHelp() {
  console.log(`Uso:
  npm.cmd run benchmark:api
  npm.cmd run benchmark:api -- --users 500 --duration 20 --ramp 8

Opcoes:
  --users NUM          Usuarios virtuais simultaneos. Padrao: 500
  --duration SEG       Duracao da carga sustentada. Padrao: 20
  --ramp SEG           Tempo para entrada gradual dos usuarios. Padrao: 8
  --timeout MS         Timeout por request. Padrao: 15000
  --think MS           Pausa entre acoes de cada usuario. Padrao: 250
  --no-video           Nao inclui rota protegida de video no mix
  --api-base URL       Base da API. Padrao: http://127.0.0.1:8020/api/v1
  --frontend-url URL   URL do frontend para healthcheck.`);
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

function createMetrics() {
  return {
    startedAt: new Date().toISOString(),
    requests: [],
    statuses: new Map(),
    errors: new Map(),
    endpoints: new Map(),
  };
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
      error: error.name || "FetchError",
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

async function cleanupBenchmarkLessons(config, metrics, teacher) {
  const lessons = await apiRequest(config, metrics, "cleanup_list_lessons", "/learning/lessons/?mine=1", {
    cookieJar: teacher.cookieJar,
  });
  const benchmarkLessons = (lessons.results || []).filter((lesson) =>
    String(lesson.title || "").startsWith("Benchmark video "),
  );

  for (const lesson of benchmarkLessons) {
    await apiRequest(config, metrics, "cleanup_delete_lesson", `/learning/lessons/${lesson.id}/`, {
      method: "DELETE",
      cookieJar: teacher.cookieJar,
    });
  }
}

async function uploadVideoFixture(config, metrics, teacher, course) {
  const videoPath = path.join(__dirname, "..", "videos", "lua-1-web.mp4");
  const videoBuffer = await fs.readFile(videoPath);
  const form = new FormData();
  const now = new Date().toISOString().replace(/[:.]/g, "-");

  form.append("course", String(course.id));
  form.append("topic", "Benchmark");
  form.append("title", `Benchmark video ${now}`);
  form.append("description", "Aula criada pelo benchmark para testar Range de video protegido.");
  form.append("published", "true");
  form.append("caption_pt_text", "Legenda curta para benchmark.");
  form.append("video_file", new Blob([videoBuffer], { type: "video/mp4" }), "benchmark-video.mp4");

  return apiRequest(config, metrics, "create_lesson", "/learning/lessons/", {
    method: "POST",
    cookieJar: teacher.cookieJar,
    body: form,
  });
}

function findLessonById(courseDetail, lessonId) {
  const lessons = (courseDetail.modules || []).flatMap((module) => module.lessons || []);
  return lessons.find((lesson) => Number(lesson.id) === Number(lessonId));
}

async function prepareScenario(config, metrics) {
  const frontend = await timedFetch(metrics, "frontend_health", config.frontendUrl, {
    timeoutMs: config.timeoutMs,
  });

  if (!frontend.ok) {
    throw new Error(`Frontend nao respondeu: HTTP ${frontend.status}.`);
  }

  const teacher = await login(config, metrics, teacherCredentials, "teacher");
  const student = await login(config, metrics, studentCredentials, "student");
  const courses = await apiRequest(config, metrics, "courses", "/learning/courses/");
  const course = courses.results?.find((item) => item.title === "HTML & CSS Completo") || courses.results?.[0];

  if (!course) {
    throw new Error("Nenhum curso publicado encontrado.");
  }

  await apiRequest(config, metrics, "enroll", `/learning/courses/${encodeURIComponent(course.slug)}/enroll/`, {
    method: "POST",
    cookieJar: student.cookieJar,
  });

  let courseDetail = await apiRequest(
    config,
    metrics,
    "course_detail",
    `/learning/courses/${encodeURIComponent(course.slug)}/`,
    { cookieJar: student.cookieJar },
  );
  let lesson = null;

  if (config.includeVideo) {
    await cleanupBenchmarkLessons(config, metrics, teacher);
    lesson = await uploadVideoFixture(config, metrics, teacher, course);
    courseDetail = await apiRequest(
      config,
      metrics,
      "course_detail",
      `/learning/courses/${encodeURIComponent(course.slug)}/`,
      { cookieJar: student.cookieJar },
    );
    lesson = findLessonById(courseDetail, lesson.id) || lesson;
  }

  return {
    teacher,
    student,
    course,
    lesson: config.includeVideo ? lesson : null,
  };
}

function chooseAction(context, includeVideo) {
  const value = Math.random();

  if (includeVideo && context.lesson?.video_source_url && value >= 0.9) {
    return "video_range";
  }

  if (value < 0.45) {
    return "courses";
  }

  if (value < 0.72) {
    return "course_detail";
  }

  if (value < 0.87) {
    return "me";
  }

  return "support_tickets";
}

async function runAction(config, metrics, context, action) {
  if (action === "courses") {
    await apiRequest(config, metrics, "courses", "/learning/courses/");
    return;
  }

  if (action === "course_detail") {
    await apiRequest(
      config,
      metrics,
      "course_detail",
      `/learning/courses/${encodeURIComponent(context.course.slug)}/`,
      { cookieJar: context.student.cookieJar },
    );
    return;
  }

  if (action === "me") {
    await apiRequest(config, metrics, "me", "/auth/me/", {
      cookieJar: context.student.cookieJar,
    });
    return;
  }

  if (action === "support_tickets") {
    await apiRequest(config, metrics, "support_tickets", "/teaching/support-tickets/", {
      cookieJar: context.student.cookieJar,
    });
    return;
  }

  if (action === "video_range") {
    const videoUrl = new URL(context.lesson.video_source_url);
    const start = Math.floor(Math.random() * 50000);
    const end = start + 65535;

    const response = await timedFetch(metrics, "video_range", videoUrl.toString(), {
      headers: {
        Cookie: context.student.cookieJar.header(),
        Origin: frontendOrigin(config),
        Range: `bytes=${start}-${end}`,
      },
      timeoutMs: config.timeoutMs,
    });

    await response.arrayBuffer();
  }
}

async function worker(config, metrics, context, index, endTime) {
  const rampDelay = config.users > 1 ? Math.floor((config.rampSeconds * 1000 * index) / config.users) : 0;
  await delay(rampDelay);

  while (performance.now() < endTime) {
    const action = chooseAction(context, config.includeVideo);

    try {
      await runAction(config, metrics, context, action);
    } catch (error) {
      if (performance.now() >= endTime) {
        break;
      }
    }

    if (config.thinkMs > 0) {
      await delay(config.thinkMs);
    }
  }
}

function summarize(metrics, elapsedSeconds, config) {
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
    includeVideo: config.includeVideo,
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
    endpoints: byEndpoint,
  };
}

function printSummary(summary) {
  console.log("");
  console.log("Benchmark CPS Academy API");
  console.log("-------------------------");
  console.log(`Usuarios virtuais: ${summary.users}`);
  console.log(`Duracao configurada: ${summary.durationSeconds}s + ramp ${summary.rampSeconds}s`);
  console.log(`Tempo real: ${summary.elapsedSeconds.toFixed(1)}s`);
  console.log(`Video no mix: ${summary.includeVideo ? "sim" : "nao"}`);
  console.log(`Requests totais: ${summary.total}`);
  console.log(`Sucesso: ${summary.ok} (${summary.successRate.toFixed(1)}%)`);
  console.log(`Falhas/timeouts: ${summary.failed}`);
  console.log(`Throughput: ${summary.requestsPerSecond.toFixed(2)} req/s`);
  console.log(
    `Latencia geral: avg ${summary.latencyMs.avg.toFixed(0)}ms | p50 ${summary.latencyMs.p50.toFixed(
      0,
    )}ms | p95 ${summary.latencyMs.p95.toFixed(0)}ms | p99 ${summary.latencyMs.p99.toFixed(0)}ms | max ${summary.latencyMs.max.toFixed(0)}ms`,
  );
  console.log(`Status HTTP: ${JSON.stringify(summary.statuses)}`);

  if (Object.keys(summary.errors).length > 0) {
    console.log(`Erros: ${JSON.stringify(summary.errors)}`);
  }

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

  console.log(`Preparando benchmark em ${config.apiBase} com ${config.users} usuarios virtuais...`);
  try {
    const setupStart = performance.now();
    context = await prepareScenario(config, setupMetrics);
    const setupMs = performance.now() - setupStart;
    console.log(`Cenario pronto em ${setupMs.toFixed(0)}ms. Iniciando carga...`);

    const metrics = createMetrics();
    const start = performance.now();
    const endTime = start + (config.rampSeconds + config.durationSeconds) * 1000;
    await Promise.all(
      Array.from({ length: config.users }, (_, index) => worker(config, metrics, context, index, endTime)),
    );
    const elapsedSeconds = (performance.now() - start) / 1000;
    const summary = summarize(metrics, elapsedSeconds, config);
    printSummary(summary);

    if (summary.successRate < 95 || summary.latencyMs.p95 > config.timeoutMs * 0.8) {
      process.exitCode = 1;
    }
  } finally {
    if (context?.teacher) {
      try {
        const cleanupMetrics = createMetrics();
        await cleanupBenchmarkLessons(config, cleanupMetrics, context.teacher);
        console.log("Limpeza de benchmark: aulas de teste removidas.");
      } catch (error) {
        console.warn(`Aviso: limpeza final de benchmark falhou: ${error.message}`);
      }
    }
  }
}

main().catch((error) => {
  console.error(`ERRO: ${error.message}`);
  process.exitCode = 1;
});
