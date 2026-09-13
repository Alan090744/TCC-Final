const fs = require("fs/promises");
const path = require("path");

const API_BASE = process.env.CPS_API_BASE || "http://127.0.0.1:8020/api/v1";
const FRONTEND_URL =
  process.env.CPS_FRONTEND_URL || "http://127.0.0.1:5520/html/site.html";
const FRONTEND_ORIGIN = new URL(FRONTEND_URL).origin;
const teacherCredentials = {
  email: process.env.CPS_TEACHER_EMAIL || "professor.cps@etec.sp.gov.br",
  password: process.env.CPS_TEACHER_PASSWORD || "etec2026",
};
const studentCredentials = {
  email: process.env.CPS_STUDENT_EMAIL || "aluno.cps@etec.sp.gov.br",
  password: process.env.CPS_STUDENT_PASSWORD || "2026",
};

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function readResponse(response) {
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

async function request(pathname, options = {}) {
  const headers = new Headers(options.headers || {});

  if (!headers.has("Origin")) {
    headers.set("Origin", FRONTEND_ORIGIN);
  }

  if (options.cookieJar) {
    options.cookieJar.apply(headers);
  }

  let body = options.body;

  if (body && !(body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(body);
  }

  const response = await fetch(`${API_BASE}${pathname}`, {
    method: options.method || "GET",
    headers,
    body,
  });
  options.cookieJar?.store(response);
  const payload = await readResponse(response);

  if (!response.ok) {
    const detail =
      payload?.detail ||
      payload?.non_field_errors?.join(" ") ||
      JSON.stringify(payload);
    throw new Error(`${options.method || "GET"} ${pathname} falhou: ${detail}`);
  }

  return payload;
}

async function login(credentials, expectedRole) {
  const cookieJar = createCookieJar();
  const session = await request("/auth/login/", {
    method: "POST",
    cookieJar,
    body: credentials,
  });

  assert(!session.token, `Login ainda expôs token para ${credentials.email}.`);
  assert(cookieJar.header().includes("cps_auth_token="), `Login sem cookie HttpOnly para ${credentials.email}.`);
  assert(
    session.user?.role === expectedRole,
    `Perfil inesperado para ${credentials.email}: ${session.user?.role}.`,
  );
  session.cookieJar = cookieJar;
  return session;
}

async function registerStudent() {
  const now = Date.now();
  const credentials = {
    email: `aluno.teste.${now}@etec.sp.gov.br`,
    password: "2026",
  };
  const cookieJar = createCookieJar();
  const session = await request("/auth/register/", {
    method: "POST",
    cookieJar,
    body: {
      first_name: "Aluno",
      last_name: "Cadastro",
      email: credentials.email,
      password: credentials.password,
      password_confirm: credentials.password,
    },
  });

  assert(!session.token, "Cadastro ainda expôs token no JSON.");
  assert(cookieJar.header().includes("cps_auth_token="), "Cadastro nao retornou cookie de sessao.");
  assert(session.user?.role === "student", "Cadastro publico criou perfil diferente de aluno.");

  const loggedIn = await login(credentials, "student");
  assert(
    Number(loggedIn.user.id) === Number(session.user.id),
    "Login apos cadastro retornou outro usuario.",
  );

  return loggedIn;
}

async function checkFrontend() {
  const response = await fetch(FRONTEND_URL);
  assert(response.ok, `Frontend nao respondeu em ${FRONTEND_URL}.`);
}

async function publishEncryptedVideo(teacher, student, course) {
  const videoPath = path.join(__dirname, "..", "videos", "lua-1-web.mp4");
  const videoBuffer = await fs.readFile(videoPath);
  const now = new Date().toISOString().replace(/[:.]/g, "-");
  const form = new FormData();

  form.append("course", String(course.id));
  form.append("topic", "Teste automatizado");
  form.append("title", `Fluxo de video ${now}`);
  form.append("description", "Aula criada pelo tester de fluxo para validar upload criptografado.");
  form.append("published", "true");
  form.append("caption_pt_text", "Legenda de teste em portugues.");
  form.append("caption_en_text", "Test caption in English.");
  form.append("caption_es_text", "Subtitulo de prueba en espanol.");
  form.append("video_file", new Blob([videoBuffer], { type: "video/mp4" }), "fluxo-video.mp4");

  const lesson = await request("/learning/lessons/", {
    method: "POST",
    cookieJar: teacher.cookieJar,
    body: form,
  });

  assert(lesson.id, "A API nao retornou o ID da aula publicada.");
  assert(lesson.video_file === "protected", "A aula nao foi marcada como video protegido.");
  assert(
    String(lesson.video_source_url || "").includes(`/learning/lessons/${lesson.id}/video/`),
    "A URL do video nao aponta para a rota protegida.",
  );

  await request(`/learning/courses/${encodeURIComponent(course.slug)}/enroll/`, {
    method: "POST",
    cookieJar: student.cookieJar,
  });

  const courseDetail = await request(`/learning/courses/${encodeURIComponent(course.slug)}/`, {
    cookieJar: student.cookieJar,
  });
  const lessons = (courseDetail.modules || []).flatMap((module) => module.lessons || []);
  assert(
    lessons.some((item) => Number(item.id) === Number(lesson.id)),
    "Aluno matriculado nao encontrou a aula publicada na area do curso.",
  );

  const videoUrl = new URL(lesson.video_source_url, API_BASE).toString();
  const videoResponse = await fetch(videoUrl, {
    headers: { Cookie: student.cookieJar.header(), Origin: FRONTEND_ORIGIN },
  });
  assert(videoResponse.ok, `Aluno nao conseguiu acessar o video protegido: ${videoResponse.status}.`);
  const streamedVideo = Buffer.from(await videoResponse.arrayBuffer());
  assert(streamedVideo.length > 0, "Video descriptografado voltou vazio.");
  assert(
    (videoResponse.headers.get("content-type") || "").includes("video/mp4"),
    "Video protegido nao foi servido como MP4.",
  );

  const rangeResponse = await fetch(videoUrl, {
    headers: { Cookie: student.cookieJar.header(), Origin: FRONTEND_ORIGIN, Range: "bytes=0-99" },
  });
  assert(rangeResponse.status === 206, `Video protegido nao respondeu HTTP 206 para Range: ${rangeResponse.status}.`);
  assert(
    (rangeResponse.headers.get("content-range") || "").startsWith("bytes 0-99/"),
    "Video protegido nao retornou Content-Range esperado.",
  );

  return lesson;
}

async function deletePublishedLesson(teacher, lesson) {
  if (!lesson?.id) {
    return false;
  }

  await request(`/learning/lessons/${encodeURIComponent(lesson.id)}/`, {
    method: "DELETE",
    cookieJar: teacher.cookieJar,
  });

  return true;
}

async function verifySupportFlow(teacher, student, course) {
  const now = new Date().toISOString();
  const subject = `Duvida automatizada ${now}`;
  const content = "Aluno quer confirmar se a duvida fica armazenada e respondida.";
  const replyContent = `Resposta validada pelo tester ${now}`;

  const ticket = await request("/teaching/support-tickets/", {
    method: "POST",
    cookieJar: student.cookieJar,
    body: {
      course: course.id,
      subject,
      content,
    },
  });

  assert(ticket.id, "Chamado nao retornou ID.");
  assert(ticket.messages?.some((message) => message.content === content), "Mensagem do aluno nao foi listada.");

  await request(`/teaching/support-tickets/${ticket.id}/reply/`, {
    method: "POST",
    cookieJar: teacher.cookieJar,
    body: { content: replyContent },
  });

  const studentTickets = await request("/teaching/support-tickets/", {
    cookieJar: student.cookieJar,
  });
  const updatedTicket = studentTickets.results.find((item) => Number(item.id) === Number(ticket.id));

  assert(updatedTicket, "Aluno nao encontrou o chamado respondido.");
  assert(updatedTicket.status === "answered", "Chamado nao ficou com status respondido.");
  assert(
    updatedTicket.messages.some(
      (message) => message.content === replyContent && message.author?.role === "teacher",
    ),
    "Resposta do professor nao apareceu para o aluno.",
  );

  return ticket;
}

async function deleteSupportTicket(user, ticket) {
  const response = await fetch(`${API_BASE}/teaching/support-tickets/${ticket.id}/`, {
    method: "DELETE",
    headers: {
      Cookie: user.cookieJar.header(),
      Origin: FRONTEND_ORIGIN,
    },
  });

  return response.ok;
}

async function verifyAssessmentFlow(teacher, student, course) {
  const feedback = `Feedback automatizado ${new Date().toISOString()}`;
  const score = 9.4;
  const status = "approved";
  const assessment = await request("/teaching/assessments/", {
    method: "POST",
    cookieJar: teacher.cookieJar,
    body: {
      course: course.id,
      student: student.user.id,
      score,
      status,
      feedback,
    },
  });

  assert(Number(assessment.score) === score, "Nota retornada pela API ficou diferente da enviada.");
  assert(assessment.status === status, "Status retornado pela API ficou diferente do enviado.");
  assert(assessment.feedback === feedback, "Feedback retornado pela API ficou diferente do enviado.");

  const studentAssessments = await request("/teaching/assessments/", {
    cookieJar: student.cookieJar,
  });
  assert(
    studentAssessments.results.some(
      (item) =>
        Number(item.course_id) === Number(course.id) &&
        Number(item.student_id) === Number(student.user.id) &&
        Number(item.score) === score &&
        item.status === status &&
        item.feedback === feedback,
    ),
    "Aluno nao conseguiu consultar a propria avaliacao.",
  );

  const teacherStudents = await request("/teaching/students/", {
    cookieJar: teacher.cookieJar,
  });
  assert(
    teacherStudents.results.some(
      (item) =>
        Number(item.course?.id) === Number(course.id) &&
        Number(item.student?.id) === Number(student.user.id) &&
        Number(item.assessment?.score) === score &&
        item.assessment?.status === status,
    ),
    "Tela do professor nao receberia a avaliacao salva na lista de alunos.",
  );

  return assessment;
}

async function deleteAssessment(teacher, assessment) {
  const response = await fetch(`${API_BASE}/teaching/assessments/${assessment.id}/`, {
    method: "DELETE",
    headers: {
      Cookie: teacher.cookieJar.header(),
      Origin: FRONTEND_ORIGIN,
    },
  });

  return response.status === 204;
}

async function main() {
  let teacher;
  let student;
  let lesson;
  let assessment;
  let ticket;
  let testLessonDeleted = false;
  let testAssessmentDeleted = false;
  let testTicketDeleted = false;

  try {
    await checkFrontend();
    teacher = await login(teacherCredentials, "teacher");
    student = await login(studentCredentials, "student");
    await registerStudent();
    const courses = await request("/learning/courses/");
    const course =
      courses.results.find((item) => item.title === "HTML & CSS Completo") || courses.results[0];

    assert(course, "Nenhum curso publicado foi encontrado.");

    lesson = await publishEncryptedVideo(teacher, student, course);
    await request(`/learning/lessons/${lesson.id}/progress/`, {
      method: "PUT",
      cookieJar: student.cookieJar,
      body: { watched_seconds: 30, completed: true },
    });
    ticket = await verifySupportFlow(teacher, student, course);
    assessment = await verifyAssessmentFlow(teacher, student, course);

    console.log("OK frontend ativo");
    console.log("OK login professor/aluno");
    console.log("OK cadastro publico cria aluno e permite login");
    console.log("OK video publicado, protegido, acessivel por aluno matriculado e com suporte a HTTP Range");
    console.log("OK progresso da aula salvo");
    console.log("OK duvida do aluno respondida pelo professor");
    console.log("OK nota, status e feedback salvos no MySQL e visiveis para aluno/professor");
  } finally {
    if (teacher && lesson?.id) {
      try {
        testLessonDeleted = await deletePublishedLesson(teacher, lesson);
      } catch (error) {
        console.error(`AVISO: nao foi possivel remover a aula de teste ${lesson.id}: ${error.message}`);
      }
    }

    if (teacher && assessment?.id) {
      try {
        testAssessmentDeleted = await deleteAssessment(teacher, assessment);
      } catch (error) {
        console.error(`AVISO: nao foi possivel remover a avaliacao de teste ${assessment.id}: ${error.message}`);
      }
    }

    if (student && ticket?.id) {
      try {
        testTicketDeleted = await deleteSupportTicket(student, ticket);
      } catch (error) {
        console.error(`AVISO: nao foi possivel remover a duvida de teste ${ticket.id}: ${error.message}`);
      }
    }
  }

  if (testLessonDeleted) {
    console.log("OK video/aula de teste removido apos validacao");
  }

  if (testAssessmentDeleted) {
    console.log("OK avaliacao de teste removida apos validacao");
  }

  if (testTicketDeleted) {
    console.log("OK duvida de teste removida apos validacao");
  }
}

main().catch((error) => {
  console.error(`ERRO: ${error.message}`);
  process.exitCode = 1;
});
