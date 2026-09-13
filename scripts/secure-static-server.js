const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");

const HOST = process.env.FRONTEND_HOST || "127.0.0.1";
const PORT = Number(process.env.PORT || process.env.FRONTEND_PORT || 5520);
const ROOT = path.resolve(__dirname, "..");
const API_BASE = process.env.CPS_API_BASE || "";
const API_PROXY_PREFIX = "/api/v1";
const ALLOW_EXTERNAL_VIDEO_URLS = /^(1|true|yes|on)$/i.test(
  process.env.CPS_ALLOW_EXTERNAL_VIDEO_URLS || "false",
);
let API_ORIGIN = "";
let API_PROXY_BASE = null;

try {
  API_ORIGIN = API_BASE ? new URL(API_BASE).origin : "";
  API_PROXY_BASE = API_BASE ? new URL(API_BASE) : null;
} catch (error) {
  API_ORIGIN = "";
  API_PROXY_BASE = null;
}
const ALLOWED_TOP_LEVEL = new Set(["html", "css", "js", "assets", "videos", "vendor"]);
const ALLOWED_ROOT_FILES = new Set(["index.html"]);
const HTML_ROOT_ALIASES = new Set([
  "login.html",
  "pagina2.html",
  "pagina3.html",
  "professor.html",
  "professor-avaliar.html",
  "professor-suporte.html",
  "site.html",
]);

const MIME_TYPES = {
  ".html": "text/html; charset=UTF-8",
  ".css": "text/css; charset=UTF-8",
  ".js": "application/javascript; charset=UTF-8",
  ".json": "application/json; charset=UTF-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".woff2": "font/woff2",
};

function send(response, status, body, headers = {}) {
  response.writeHead(status, {
    "Content-Type": "text/plain; charset=UTF-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
    ...headers,
  });
  response.end(body);
}

function clientApiBase() {
  return API_PROXY_BASE ? API_PROXY_PREFIX : API_BASE;
}

function isApiProxyPath(urlPath) {
  return urlPath === API_PROXY_PREFIX || urlPath.startsWith(`${API_PROXY_PREFIX}/`);
}

function proxyHeaders(request) {
  const headers = { ...request.headers };

  delete headers.host;
  delete headers.connection;
  delete headers["content-length"];
  delete headers["transfer-encoding"];

  return headers;
}

function proxyApiRequest(request, response) {
  if (!API_PROXY_BASE) {
    send(response, 502, "Proxy da API nao configurado.");
    return;
  }

  const incomingUrl = new URL(request.url || "/", "http://frontend.local");
  const suffix = incomingUrl.pathname.slice(API_PROXY_PREFIX.length) || "/";
  const basePath = API_PROXY_BASE.pathname.replace(/\/+$/, "");
  const targetUrl = new URL(API_PROXY_BASE.toString());
  targetUrl.pathname = `${basePath}${suffix}`;
  targetUrl.search = incomingUrl.search;

  const transport = targetUrl.protocol === "https:" ? https : http;
  const proxyRequest = transport.request(
    {
      protocol: targetUrl.protocol,
      hostname: targetUrl.hostname,
      port: targetUrl.port || undefined,
      method: request.method,
      path: `${targetUrl.pathname}${targetUrl.search}`,
      headers: {
        ...proxyHeaders(request),
        host: targetUrl.host,
        "x-forwarded-host": request.headers.host || "",
        "x-forwarded-proto": request.socket.encrypted ? "https" : "http",
      },
    },
    (proxyResponse) => {
      response.writeHead(proxyResponse.statusCode || 502, proxyResponse.headers);
      proxyResponse.pipe(response);
    },
  );

  proxyRequest.on("error", () => {
    if (!response.headersSent) {
      send(response, 502, "Nao foi possivel comunicar com a API.");
      return;
    }

    response.end();
  });

  request.pipe(proxyRequest);
}

function securityHeaders(contentType) {
  const apiOrigins = [
    "http://127.0.0.1:8020",
    "http://localhost:8020",
    API_ORIGIN,
  ].filter(Boolean);

  return {
    "Content-Type": contentType,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
    "Content-Security-Policy": [
      "default-src 'self'",
      "script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval' blob: https://vlibras.gov.br https://*.vlibras.gov.br https://cdn.jsdelivr.net",
      "style-src 'self' https://fonts.googleapis.com https://vlibras.gov.br https://*.vlibras.gov.br https://cdn.jsdelivr.net",
      "style-src-elem 'self' 'unsafe-inline' https://fonts.googleapis.com https://vlibras.gov.br https://*.vlibras.gov.br https://cdn.jsdelivr.net",
      "style-src-attr 'unsafe-inline'",
      "img-src 'self' data: https://vlibras.gov.br https://*.vlibras.gov.br https://cdn.jsdelivr.net",
      "font-src 'self' https://fonts.gstatic.com https://vlibras.gov.br https://*.vlibras.gov.br https://cdn.jsdelivr.net",
      `media-src 'self' ${apiOrigins.join(" ")} https://vlibras.gov.br https://*.vlibras.gov.br https://cdn.jsdelivr.net blob:`,
      "frame-src https://www.youtube.com https://www.youtube-nocookie.com https://vlibras.gov.br https://*.vlibras.gov.br https://cdn.jsdelivr.net blob:",
      "child-src https://vlibras.gov.br https://*.vlibras.gov.br https://cdn.jsdelivr.net blob:",
      `connect-src 'self' ${apiOrigins.join(" ")} https://vlibras.gov.br https://*.vlibras.gov.br https://cdn.jsdelivr.net`,
      "worker-src 'self' https://vlibras.gov.br https://*.vlibras.gov.br https://cdn.jsdelivr.net blob:",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
    ].join("; "),
  };
}

function requestedFile(urlPath) {
  const decodedPath = decodeURIComponent(urlPath.split("?")[0]);

  if (decodedPath.includes("\0")) {
    return null;
  }

  if (decodedPath === "/" || decodedPath === "") {
    return path.join(ROOT, "html", "site.html");
  }

  const normalizedPath = path.posix.normalize(decodedPath).replace(/^\/+/, "");
  const segments = normalizedPath.split("/");

  if (
    segments.some((segment) => !segment || segment === "." || segment === ".." || segment.startsWith("."))
  ) {
    return null;
  }

  if (segments.length === 1 && ALLOWED_ROOT_FILES.has(segments[0])) {
    return path.join(ROOT, segments[0]);
  }

  if (segments.length === 1 && HTML_ROOT_ALIASES.has(segments[0])) {
    return path.join(ROOT, "html", segments[0]);
  }

  if (!ALLOWED_TOP_LEVEL.has(segments[0])) {
    return null;
  }

  return path.join(ROOT, ...segments);
}

const server = http.createServer((request, response) => {
  const requestPath = (request.url || "/").split("?")[0];

  if (isApiProxyPath(requestPath)) {
    proxyApiRequest(request, response);
    return;
  }

  if (!["GET", "HEAD"].includes(request.method)) {
    send(response, 405, "Metodo nao permitido.");
    return;
  }

  if (requestPath === "/js/runtime-config.js") {
    response.writeHead(200, securityHeaders("application/javascript; charset=UTF-8"));

    if (request.method === "HEAD") {
      response.end();
      return;
    }

    response.end(
      [
        `window.CPS_API_BASE = ${JSON.stringify(clientApiBase())};`,
        `window.CPS_ALLOW_EXTERNAL_VIDEO_URLS = ${ALLOW_EXTERNAL_VIDEO_URLS ? "true" : "false"};`,
        "",
      ].join("\n"),
    );
    return;
  }

  let filePath;

  try {
    filePath = requestedFile(request.url || "/");
  } catch (error) {
    send(response, 400, "Caminho invalido.");
    return;
  }

  if (!filePath || !filePath.startsWith(`${ROOT}${path.sep}`)) {
    send(response, 403, "Arquivo bloqueado pelo servidor seguro.");
    return;
  }

  fs.stat(filePath, (statError, stats) => {
    if (statError || !stats.isFile()) {
      send(response, 404, "Arquivo nao encontrado.");
      return;
    }

    const contentType = MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream";
    response.writeHead(200, securityHeaders(contentType));

    if (request.method === "HEAD") {
      response.end();
      return;
    }

    fs.createReadStream(filePath).pipe(response);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Frontend seguro em http://${HOST}:${PORT}/html/site.html`);
});
