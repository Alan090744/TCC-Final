(function (window) {
  const DANGEROUS_MARKUP_PATTERNS = [
    /<\s*\/?\s*(script|iframe|object|embed|link|meta|style|svg|math|form|input|button)\b/i,
    /\bon[a-z]+\s*=/i,
    /\b(?:javascript|vbscript)\s*:/i,
    /\bdata\s*:\s*text\/html/i,
  ];
  const CONTROL_CHARS_SINGLE_LINE = /[\x00-\x1F\x7F]/g;
  const CONTROL_CHARS_MULTI_LINE = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;
  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const NAME_PATTERN = /^[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u00FF' -]+$/u;
  const VIDEO_EXTENSIONS = new Set(["mp4", "m4v", "mov", "webm"]);
  const DEFAULT_VIDEO_MAX_BYTES = 167772160;
  const IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp"]);
  const VIDEO_MIME_TYPES = new Set([
    "",
    "application/octet-stream",
    "video/mp4",
    "video/quicktime",
    "video/webm",
  ]);
  const IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

  function fieldName(options, fallback) {
    return (options && options.fieldName) || fallback;
  }

  function normalizeLineEndings(value) {
    return String(value == null ? "" : value).replace(/\r\n?/g, "\n");
  }

  function normalizeText(value, options) {
    const multiline = Boolean(options && options.multiline);
    const withoutControls = normalizeLineEndings(value).replace(
      multiline ? CONTROL_CHARS_MULTI_LINE : CONTROL_CHARS_SINGLE_LINE,
      "",
    );

    if (!multiline) {
      return withoutControls.replace(/\s+/g, " ").trim();
    }

    return withoutControls
      .split("\n")
      .map((line) => line.replace(/[ \t]+/g, " ").trim())
      .join("\n")
      .replace(/\n{4,}/g, "\n\n\n")
      .trim();
  }

  function hasDangerousMarkup(value) {
    return DANGEROUS_MARKUP_PATTERNS.some((pattern) => pattern.test(value));
  }

  function cleanText(value, options) {
    const config = Object.assign(
      {
        fieldName: "Campo",
        maxLength: 255,
        minLength: 0,
        multiline: false,
        required: false,
        allowDangerousMarkup: false,
      },
      options || {},
    );
    const text = normalizeText(value, config);

    if (config.required && text.length < Math.max(1, config.minLength)) {
      throw new Error(`Preencha ${config.fieldName}.`);
    }

    if (text && text.length < config.minLength) {
      throw new Error(`${config.fieldName} esta muito curto.`);
    }

    if (text.length > config.maxLength) {
      throw new Error(
        `${config.fieldName} deve ter no maximo ${config.maxLength} caracteres.`,
      );
    }

    if (!config.allowDangerousMarkup && hasDangerousMarkup(text)) {
      throw new Error(`${config.fieldName} contem conteudo potencialmente perigoso.`);
    }

    return text;
  }

  function validateEmail(value, options) {
    const email = cleanText(value, {
      fieldName: fieldName(options, "e-mail"),
      maxLength: 254,
      required: true,
    }).toLowerCase();

    if (!EMAIL_PATTERN.test(email)) {
      throw new Error("Informe um e-mail valido.");
    }

    return email;
  }

  function validatePassword(value, options) {
    const password = String(value == null ? "" : value);
    const name = fieldName(options, "senha");

    if (!password) {
      throw new Error(`Preencha ${name}.`);
    }

    if (CONTROL_CHARS_SINGLE_LINE.test(password)) {
      CONTROL_CHARS_SINGLE_LINE.lastIndex = 0;
      throw new Error(`${name} contem caracteres invalidos.`);
    }

    CONTROL_CHARS_SINGLE_LINE.lastIndex = 0;

    if (password.length > 128) {
      throw new Error(`${name} deve ter no maximo 128 caracteres.`);
    }

    return password;
  }

  function validatePersonName(value, options) {
    const name = cleanText(value, {
      fieldName: fieldName(options, "nome"),
      maxLength: (options && options.maxLength) || 60,
      required: Boolean(options && options.required),
    });

    if (name && !NAME_PATTERN.test(name)) {
      throw new Error(`${fieldName(options, "nome")} deve conter apenas letras e espacos.`);
    }

    return name;
  }

  function validateUrl(value, options) {
    const url = cleanText(value, {
      fieldName: fieldName(options, "URL"),
      maxLength: 2048,
      required: Boolean(options && options.required),
    });

    if (!url) {
      return "";
    }

    let parsed;
    try {
      parsed = new URL(url);
    } catch (error) {
      throw new Error(`${fieldName(options, "URL")} invalida.`);
    }

    if (!["http:", "https:"].includes(parsed.protocol)) {
      throw new Error(`${fieldName(options, "URL")} deve comecar com http ou https.`);
    }

    return parsed.toString();
  }

  function validateVideoFile(file, options) {
    if (!file) {
      if (options && options.required) {
        throw new Error("Escolha um arquivo de video.");
      }

      return null;
    }

    const maxBytes = (options && options.maxBytes) || DEFAULT_VIDEO_MAX_BYTES;
    const extension = String(file.name || "")
      .split(".")
      .pop()
      .toLowerCase();

    if (!VIDEO_EXTENSIONS.has(extension)) {
      throw new Error("Envie um video em MP4, M4V, MOV ou WEBM.");
    }

    if (!VIDEO_MIME_TYPES.has(file.type || "")) {
      throw new Error("Tipo de arquivo de video nao permitido.");
    }

    if (file.size > maxBytes) {
      throw new Error(
        `Video acima do limite permitido de ${Math.floor(maxBytes / 1024 / 1024)} MB.`,
      );
    }

    return file;
  }

  function validateImageFile(file, options) {
    if (!file) {
      if (options && options.required) {
        throw new Error("Escolha uma imagem para o perfil.");
      }

      return null;
    }

    const maxBytes = (options && options.maxBytes) || 3145728;
    const extension = String(file.name || "")
      .split(".")
      .pop()
      .toLowerCase();

    if (!IMAGE_EXTENSIONS.has(extension) || !IMAGE_MIME_TYPES.has(file.type || "")) {
      throw new Error("Use uma imagem JPG, PNG ou WEBP.");
    }

    if (file.size > maxBytes) {
      throw new Error("Imagem acima do limite de 3 MB.");
    }

    return file;
  }

  function validateNumber(value, options) {
    const config = Object.assign(
      { fieldName: "numero", min: Number.NEGATIVE_INFINITY, max: Number.POSITIVE_INFINITY },
      options || {},
    );
    const number = Number(value);

    if (!Number.isFinite(number) || number < config.min || number > config.max) {
      throw new Error(
        `${config.fieldName} deve estar entre ${config.min} e ${config.max}.`,
      );
    }

    return number;
  }

  function validateChoice(value, choices, options) {
    const text = cleanText(value, {
      fieldName: fieldName(options, "opcao"),
      maxLength: (options && options.maxLength) || 120,
      required: Boolean(options && options.required),
    });

    if (text && Array.isArray(choices) && choices.length && !choices.includes(text)) {
      throw new Error(`${fieldName(options, "opcao")} invalida.`);
    }

    return text;
  }

  window.CPSValidation = Object.freeze({
    cleanText,
    hasDangerousMarkup,
    normalizeText,
    validateChoice,
    validateEmail,
    validateImageFile,
    validateNumber,
    validatePassword,
    validatePersonName,
    validateUrl,
    validateVideoFile,
  });
})(window);
