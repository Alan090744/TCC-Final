const FRONTEND_ORIGIN = process.env.CPS_FRONTEND_ORIGIN || "http://127.0.0.1:5520";
const BACKEND_ORIGIN = process.env.CPS_BACKEND_ORIGIN || "http://127.0.0.1:8020";
const API_BASE = `${BACKEND_ORIGIN}/api/v1`;

const pages = [
  "/",
  "/index.html",
  "/html/site.html",
  "/html/pagina2.html",
  "/html/pagina3.html",
  "/html/professor.html",
  "/html/professor-suporte.html",
  "/html/professor-avaliar.html",
];

const checkedAssets = new Map();
const failures = [];

function fail(message) {
  failures.push(message);
}

function assert(condition, message) {
  if (!condition) {
    fail(message);
  }
}

function isIgnoredUrl(value) {
  return (
    !value ||
    value.startsWith("#") ||
    value.startsWith("mailto:") ||
    value.startsWith("tel:") ||
    value.startsWith("javascript:")
  );
}

function localReferences(html, pageUrl) {
  const urls = new Set();
  const attributePattern = /\b(?:src|href)=["']([^"']+)["']/gi;

  for (const match of html.matchAll(attributePattern)) {
    const raw = match[1].trim();

    if (isIgnoredUrl(raw)) {
      continue;
    }

    let url;

    try {
      url = new URL(raw, pageUrl);
    } catch (error) {
      fail(`Referencia invalida em ${pageUrl}: ${raw}`);
      continue;
    }

    if (url.origin === FRONTEND_ORIGIN) {
      url.hash = "";
      urls.add(url.toString());
    }
  }

  return Array.from(urls);
}

function splitSetCookie(headers) {
  if (typeof headers.getSetCookie === "function") {
    return headers.getSetCookie();
  }

  const value = headers.get("set-cookie");
  return value ? value.split(/,(?=\s*[^;,]+=)/) : [];
}

function cookieHeader(response) {
  const cookies = splitSetCookie(response.headers)
    .map((header) => header.split(";")[0].trim())
    .filter(Boolean);
  return cookies.join("; ");
}

async function json(response) {
  const text = await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch (error) {
    fail(`Resposta JSON invalida de ${response.url}.`);
    return null;
  }
}

async function checkPage(pathname) {
  const url = `${FRONTEND_ORIGIN}${pathname}`;
  const response = await fetch(url);
  const body = await response.text();

  assert(response.ok, `Pagina ${pathname} respondeu HTTP ${response.status}.`);
  assert(body.length > 200, `Pagina ${pathname} veio vazia ou pequena demais.`);

  for (const assetUrl of localReferences(body, url)) {
    if (checkedAssets.has(assetUrl)) {
      continue;
    }

    const assetResponse = await fetch(assetUrl, { method: "HEAD" });
    checkedAssets.set(assetUrl, {
      status: assetResponse.status,
      type: assetResponse.headers.get("content-type") || "",
    });

    assert(assetResponse.ok, `Arquivo local ${assetUrl} respondeu HTTP ${assetResponse.status}.`);
  }
}

async function checkCors() {
  const response = await fetch(`${API_BASE}/auth/login/`, {
    method: "OPTIONS",
    headers: {
      Origin: FRONTEND_ORIGIN,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "Content-Type",
    },
  });

  assert(response.ok || response.status === 204, `Preflight CORS respondeu HTTP ${response.status}.`);
  assert(
    response.headers.get("access-control-allow-origin") === FRONTEND_ORIGIN,
    "Backend nao liberou a origem do frontend no CORS.",
  );
  assert(
    response.headers.get("access-control-allow-credentials") === "true",
    "Backend nao liberou credenciais/cookies no CORS.",
  );
}

async function checkApiAndSession() {
  const docs = await fetch(`${BACKEND_ORIGIN}/api/docs/`);
  assert(docs.ok, `Backend docs respondeu HTTP ${docs.status}.`);

  const login = await fetch(`${API_BASE}/auth/login/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: FRONTEND_ORIGIN,
    },
    body: JSON.stringify({
      email: "aluno.cps@etec.sp.gov.br",
      password: "2026",
    }),
  });
  const loginPayload = await json(login);
  const setCookie = splitSetCookie(login.headers).join("; ");
  const cookies = cookieHeader(login);

  assert(login.ok, `Login do aluno respondeu HTTP ${login.status}.`);
  assert(setCookie.includes("cps_auth_token="), "Login nao retornou cookie cps_auth_token.");
  assert(/httponly/i.test(setCookie), "Cookie de sessao nao esta HttpOnly.");
  assert(!Object.prototype.hasOwnProperty.call(loginPayload || {}, "token"), "Login ainda expoe token no JSON.");
  assert(loginPayload?.user?.role === "student", "Login do aluno retornou perfil inesperado.");

  const me = await fetch(`${API_BASE}/auth/me/`, {
    headers: {
      Cookie: cookies,
      Origin: FRONTEND_ORIGIN,
    },
  });
  const mePayload = await json(me);

  assert(me.ok, `Consulta da sessao respondeu HTTP ${me.status}.`);
  assert(mePayload?.role === "student", "Sessao autenticada nao voltou como aluno.");

  const courses = await fetch(`${API_BASE}/learning/courses/`, {
    headers: {
      Cookie: cookies,
      Origin: FRONTEND_ORIGIN,
    },
  });
  const coursesPayload = await json(courses);
  const courseCount = Array.isArray(coursesPayload?.results) ? coursesPayload.results.length : 0;

  assert(courses.ok, `Listagem de cursos respondeu HTTP ${courses.status}.`);
  assert(courseCount > 0, "Listagem de cursos nao retornou dados do banco.");

  return {
    loginUser: loginPayload?.user?.email || loginPayload?.user?.id,
    courseCount,
  };
}

async function checkFrontendProxySession() {
  const frontendHost = new URL(FRONTEND_ORIGIN).hostname;
  const isLocalFrontend = ["localhost", "127.0.0.1", ""].includes(frontendHost);

  if (isLocalFrontend) {
    return null;
  }

  const runtime = await fetch(`${FRONTEND_ORIGIN}/js/runtime-config.js`);
  const runtimeText = await runtime.text();

  assert(runtime.ok, `Runtime config do frontend respondeu HTTP ${runtime.status}.`);
  assert(
    runtimeText.includes('window.CPS_API_BASE = "/api/v1";'),
    "Frontend hospedado nao esta usando proxy same-origin em /api/v1.",
  );

  const login = await fetch(`${FRONTEND_ORIGIN}/api/v1/auth/login/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: FRONTEND_ORIGIN,
    },
    body: JSON.stringify({
      email: "aluno.cps@etec.sp.gov.br",
      password: "2026",
    }),
  });
  const loginPayload = await json(login);
  const setCookie = splitSetCookie(login.headers).join("; ");
  const cookies = cookieHeader(login);

  assert(login.ok, `Login pelo proxy do frontend respondeu HTTP ${login.status}.`);
  assert(setCookie.includes("cps_auth_token="), "Proxy do frontend nao repassou cookie de login.");
  assert(/httponly/i.test(setCookie), "Cookie via proxy nao preservou HttpOnly.");
  assert(loginPayload?.user?.role === "student", "Login via proxy retornou perfil inesperado.");

  const me = await fetch(`${FRONTEND_ORIGIN}/api/v1/auth/me/`, {
    headers: {
      Cookie: cookies,
    },
  });
  const mePayload = await json(me);

  assert(me.ok, `Sessao via proxy do frontend respondeu HTTP ${me.status}.`);
  assert(mePayload?.role === "student", "Sessao via proxy nao voltou como aluno.");

  return true;
}

async function main() {
  for (const page of pages) {
    await checkPage(page);
  }

  await checkCors();
  const api = await checkApiAndSession();
  const frontendProxy = await checkFrontendProxySession();

  if (failures.length) {
    console.error("Falhas de conectividade encontradas:");
    failures.forEach((message) => console.error(`- ${message}`));
    process.exitCode = 1;
    return;
  }

  console.log("OK paginas principais do frontend responderam");
  console.log(`OK ${checkedAssets.size} arquivos locais referenciados pelo frontend responderam`);
  console.log("OK CORS do backend aceita a origem do frontend com cookies");
  console.log("OK login gera cookie HttpOnly sem expor token no JSON");
  if (frontendProxy) {
    console.log("OK frontend hospedado autentica pelo proxy same-origin /api/v1");
  }
  console.log(`OK backend leu ${api.courseCount} cursos vindos do MySQL`);
  console.log("OK frontend, backend e banco estao conectados no fluxo principal");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
