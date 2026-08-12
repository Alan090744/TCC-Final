const fs = require("fs");

const allowedTypes = new Set([
  "build",
  "chore",
  "ci",
  "docs",
  "feat",
  "fix",
  "perf",
  "refactor",
  "revert",
  "style",
  "test",
]);

const messageFile = process.argv[2];
const rawMessage = messageFile
  ? fs.existsSync(messageFile)
    ? fs.readFileSync(messageFile, "utf8")
    : process.argv.slice(2).join(" ")
  : process.argv.slice(2).join(" ");
const firstLine = rawMessage
  .split(/\r?\n/)
  .map((line) => line.trim())
  .find((line) => line && !line.startsWith("#"));
const pattern = /^([a-z]+)(\([a-z0-9-]+\))?(!)?: .{1,72}$/;

if (!firstLine || !pattern.test(firstLine)) {
  console.error("Mensagem fora do padrao Conventional Commits.");
  console.error("Formato: tipo(escopo opcional): descricao curta");
  console.error("Exemplo: feat(deploy): prepare production docker setup");
  process.exit(1);
}

const type = firstLine.match(pattern)[1];

if (!allowedTypes.has(type)) {
  console.error(`Tipo invalido: ${type}`);
  console.error(`Tipos aceitos: ${Array.from(allowedTypes).join(", ")}`);
  process.exit(1);
}

process.exit(0);
