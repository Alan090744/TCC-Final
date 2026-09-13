(function () {
  const fallbackCourses = {
    "html-css-completo": {
      title: "HTML & CSS Completo",
      description: "Domine a base do desenvolvimento web com HTML5 e CSS3 modernos.",
      tags: ["HTML", "CSS"],
      level: "Iniciante",
      levelClass: "",
      duration_hours: 40,
      students: "1200 alunos",
    },
    "javascript-do-zero-ao-avancado": {
      title: "JavaScript do Zero ao Avan\u00e7ado",
      description: "Aprenda JavaScript moderno com ES6+, async/await e manipula\u00e7\u00e3o do DOM.",
      tags: ["JavaScript", "ES6+"],
      level: "Intermedi\u00e1rio",
      levelClass: "intermediate",
      duration_hours: 50,
      students: "980 alunos",
    },
    "react-typescript": {
      title: "React & TypeScript",
      description: "Construa aplica\u00e7\u00f5es robustas com React, Hooks e TypeScript.",
      tags: ["React", "TypeScript"],
      level: "Avan\u00e7ado",
      levelClass: "advanced",
      duration_hours: 60,
      students: "760 alunos",
    },
    "node-js-express": {
      title: "Node.js & Express",
      description: "Crie APIs REST profissionais com Node.js, Express e MongoDB.",
      tags: ["Node.js", "Express"],
      level: "Intermedi\u00e1rio",
      levelClass: "intermediate",
      duration_hours: 45,
      students: "840 alunos",
    },
    "python-django": {
      title: "Python & Django",
      description: "Desenvolva aplica\u00e7\u00f5es web completas com Python e Django.",
      tags: ["Python", "Django"],
      level: "Intermedi\u00e1rio",
      levelClass: "intermediate",
      duration_hours: 48,
      students: "620 alunos",
    },
    "banco-de-dados-sql-nosql": {
      title: "Banco de Dados SQL & NoSQL",
      description: "Domine PostgreSQL, MySQL e MongoDB para qualquer projeto.",
      tags: ["SQL", "MongoDB"],
      level: "Iniciante",
      levelClass: "",
      duration_hours: 38,
      students: "690 alunos",
    },
    "figma-para-developers": {
      title: "Figma para Developers",
      description: "Aprenda a criar prot\u00f3tipos e design systems profissionais.",
      tags: ["Figma", "Prototyping"],
      level: "Iniciante",
      levelClass: "",
      duration_hours: 30,
      students: "510 alunos",
    },
    "ui-ux-design-avancado": {
      title: "UI/UX Design Avan\u00e7ado",
      description: "Aprofunde pesquisa, usabilidade e design systems.",
      tags: ["UX Research", "Design Thinking"],
      level: "Avan\u00e7ado",
      levelClass: "advanced",
      duration_hours: 42,
      students: "450 alunos",
    },
    "tailwind-css-masterclass": {
      title: "Tailwind CSS Masterclass",
      description: "Estilize interfaces modernas com utility-first CSS.",
      tags: ["Tailwind", "CSS"],
      level: "Intermedi\u00e1rio",
      levelClass: "intermediate",
      duration_hours: 28,
      students: "570 alunos",
    },
  };

  const api = window.CPSApi;
  const validation = window.CPSValidation;
  const requestedCourse =
    new URLSearchParams(window.location.search).get("curso") || "html-css-completo";
  const fallbackCourse = fallbackCourses[requestedCourse] || fallbackCourses["html-css-completo"];
  const player = document.querySelector(".player");
  const playerTitle = player && player.querySelector("h2");
  const playerText = player && player.querySelector("p");
  const sidebarList = document.querySelector(".sidebar ol");
  const supportCourseLabel = document.querySelector("[data-student-support-course]");
  const questionForm = document.querySelector("[data-student-question-form]");
  const questionSubject = document.querySelector("[data-question-subject]");
  const questionContent = document.querySelector("[data-question-content]");
  const questionFeedback = document.querySelector("[data-question-feedback]");
  const ticketList = document.querySelector("[data-student-ticket-list]");
  let activeCourse = null;
  let activeLessons = [];
  let completedLessons = new Set();
  let selectedLessonIndex = 0;
  let activeVideoObjectUrl = null;
  const captionLanguages = [
    { code: "pt", label: "Português", shortLabel: "PT" },
    { code: "en", label: "English", shortLabel: "EN" },
    { code: "es", label: "Español", shortLabel: "ES" },
  ];

  if (!player || !sidebarList) {
    return;
  }

  function normalizeText(value) {
    return api && api.normalizeText
      ? api.normalizeText(value)
      : (value || "").trim().toLowerCase();
  }

  function cleanTextInput(value, options) {
    if (validation && validation.cleanText) {
      return validation.cleanText(value, options);
    }

    return (value || "").trim();
  }

  function escapeHTML(value) {
    const element = document.createElement("span");
    element.textContent = value == null ? "" : String(value);
    return element.innerHTML;
  }

  function levelLabel(level) {
    const labels = {
      beginner: "Iniciante",
      intermediate: "Intermedi\u00e1rio",
      advanced: "Avan\u00e7ado",
    };

    return labels[level] || level || "Iniciante";
  }

  function levelClass(level) {
    return level === "advanced" || level === "Avan\u00e7ado"
      ? "advanced"
      : level === "intermediate" || level === "Intermedi\u00e1rio"
        ? "intermediate"
        : "";
  }

  function secondsToLabel(seconds) {
    if (!seconds) {
      return "Vídeo aula";
    }

    const minutes = Math.floor(seconds / 60);
    const rest = String(seconds % 60).padStart(2, "0");
    return `${minutes}:${rest}`;
  }

  function setMetaValue(element, value) {
    if (!element) {
      return;
    }

    const icon = element.querySelector("i");
    element.replaceChildren();

    if (icon) {
      element.appendChild(icon);
    }

    element.append(` ${value}`);
  }

  function courseTags(course) {
    if (course.tags) {
      return course.tags;
    }

    if (course.category && course.category.name) {
      return [course.category.name];
    }

    return fallbackCourse.tags || [];
  }

  function updateCourseHeader(course, lessons) {
    const hero = document.querySelector(".course-hero");
    const tags = hero && hero.querySelector(".tags");
    const title = hero && hero.querySelector("h1");
    const description = hero && hero.querySelector(".wrap > p");
    const meta = hero ? Array.from(hero.querySelectorAll(".course-meta span")) : [];
    const sidebarSummary = document.querySelector(".sidebar-head p");
    const readableLevel = levelLabel(course.level);

    document.title = course.title;

    if (title) {
      title.textContent = course.title;
    }

    if (description) {
      description.textContent = course.description || course.summary || "";
    }

    if (tags) {
      tags.replaceChildren();
      courseTags(course).forEach((tag) => {
        const element = document.createElement("span");
        element.textContent = tag;
        tags.appendChild(element);
      });

      const level = document.createElement("span");
      level.className = `level ${levelClass(course.level)}`.trim();
      level.textContent = readableLevel;
      tags.appendChild(level);
    }

    setMetaValue(meta[0], `${course.duration_hours || fallbackCourse.duration_hours}h`);
    setMetaValue(meta[1], readableLevel);
    setMetaValue(meta[2], course.students || fallbackCourse.students || "1200 alunos");
    setMetaValue(meta[3], `${lessons.length || 0} aulas`);

    if (sidebarSummary) {
      sidebarSummary.textContent = `${lessons.length || 0} aulas - ${
        course.duration_hours || fallbackCourse.duration_hours
      }h total - ${calculateCourseProgress()}% concluído`;
    }

    if (supportCourseLabel) {
      supportCourseLabel.textContent = course.title;
    }
  }

  function calculateCourseProgress() {
    const lessonCount = activeLessons.length;

    if (!lessonCount) {
      return 0;
    }

    return Math.round((completedLessons.size * 100) / lessonCount);
  }

  function readCompletedLessons(enrollment) {
    completedLessons = new Set(
      (enrollment?.lesson_progress || [])
        .filter((progress) => progress.completed && progress.lesson)
        .map((progress) => String(progress.lesson.id)),
    );
  }

  function isLessonCompleted(lesson) {
    return completedLessons.has(String(lesson && lesson.id));
  }

  function updateProgressSummary() {
    const sidebarSummary = document.querySelector(".sidebar-head p");

    if (!sidebarSummary || !activeCourse) {
      return;
    }

    sidebarSummary.textContent = `${activeLessons.length || 0} aulas - ${
      activeCourse.duration_hours || fallbackCourse.duration_hours
    }h total - ${calculateCourseProgress()}% concluído`;
  }

  function refreshLessonCompletionUI() {
    Array.from(sidebarList.children).forEach((item, index) => {
      const lesson = activeLessons[index];
      const completed = isLessonCompleted(lesson);

      item.classList.toggle("is-completed", completed);
      item.setAttribute("aria-label", completed ? `${lesson.title} concluída` : lesson.title);
    });

    updateProgressSummary();
  }

  function flattenLessons(course) {
    if (!course.modules) {
      return [];
    }

    return course.modules.flatMap((module) =>
      (module.lessons || [])
        .filter((lesson) => lesson.published !== false)
        .map((lesson) => ({
          ...lesson,
          topic: module.title,
        })),
    );
  }

  function youtubeEmbedUrl(url) {
    try {
      const parsed = new URL(url);

      if (parsed.hostname.includes("youtube.com")) {
        const videoId = parsed.searchParams.get("v");
        return videoId ? `https://www.youtube.com/embed/${videoId}` : url;
      }

      if (parsed.hostname.includes("youtu.be")) {
        const videoId = parsed.pathname.replace("/", "");
        return videoId ? `https://www.youtube.com/embed/${videoId}` : url;
      }
    } catch (error) {}

    return "";
  }

  function formatVideoTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) {
      return "0:00";
    }

    const total = Math.floor(seconds);
    const minutes = Math.floor(total / 60);
    const rest = String(total % 60).padStart(2, "0");
    return `${minutes}:${rest}`;
  }

  function captionTimeToSeconds(value) {
    if (typeof value === "number") {
      return value;
    }

    const normalized = String(value || "")
      .trim()
      .replace(",", ".");

    if (!normalized) {
      return NaN;
    }

    const parts = normalized.split(":").map(Number);

    if (parts.some((part) => Number.isNaN(part))) {
      return NaN;
    }

    return parts.reduce((total, part) => total * 60 + part, 0);
  }

  function captionFromPlainText(text, duration) {
    const sentences = String(text || "")
      .split(/(?<=[.!?])\s+/)
      .map((sentence) => sentence.trim())
      .filter(Boolean);

    if (!sentences.length) {
      return [];
    }

    const cueDuration = Math.max(3, Math.min(8, (duration || 24) / sentences.length));

    return sentences.map((sentence, index) => ({
      start: index * cueDuration,
      end: (index + 1) * cueDuration,
      text: sentence,
    }));
  }

  function parseWebVtt(text) {
    return String(text || "")
      .replace(/\r/g, "")
      .split(/\n{2,}/)
      .flatMap((block) => {
        const lines = block
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean);
        const timingIndex = lines.findIndex((line) => line.includes("-->"));

        if (timingIndex < 0) {
          return [];
        }

        const [startRaw, endRaw] = lines[timingIndex].split("-->");
        const start = captionTimeToSeconds(startRaw.trim().split(/\s+/)[0]);
        const end = captionTimeToSeconds(endRaw.trim().split(/\s+/)[0]);
        const cueText = lines
          .slice(timingIndex + 1)
          .join("\n")
          .replace(/<[^>]+>/g, "")
          .trim();

        if (!Number.isFinite(start) || !Number.isFinite(end) || !cueText) {
          return [];
        }

        return [{ start, end, text: cueText }];
      });
  }

  function normalizeCaptionCue(cue) {
    const start = captionTimeToSeconds(cue.start ?? cue.start_time ?? cue.from);
    const end = captionTimeToSeconds(cue.end ?? cue.end_time ?? cue.to);
    const text = cue.text || cue.caption || cue.label || "";

    if (!Number.isFinite(start) || !Number.isFinite(end) || !String(text).trim()) {
      return null;
    }

    return {
      start,
      end,
      text: String(text).trim(),
    };
  }

  function captionLanguage(language) {
    return (
      captionLanguages.find((item) => item.code === language) ||
      captionLanguages[0]
    );
  }

  function captionTrackValue(value, language) {
    if (!value) {
      return null;
    }

    if (Array.isArray(value)) {
      const languageTrack = value.find(
        (item) =>
          item &&
          (item.language === language ||
            item.lang === language ||
            item.code === language ||
            item.locale === language),
      );

      if (languageTrack) {
        return (
          languageTrack.cues ||
          languageTrack.items ||
          languageTrack.text ||
          languageTrack.content ||
          languageTrack.url ||
          languageTrack.src ||
          null
        );
      }

      return language === "pt" ? value : null;
    }

    if (typeof value === "object") {
      return value[language] || value[captionLanguage(language).label] || null;
    }

    return language === "pt" ? value : null;
  }

  function looksLikeCaptionUrl(value) {
    return /^(https?:|\/|\.\/|\.\.\/)|\.(vtt|srt|txt)([?#].*)?$/i.test(String(value || ""));
  }

  function cuesFromCaptionValue(value, lesson) {
    if (Array.isArray(value)) {
      return value.map(normalizeCaptionCue).filter(Boolean);
    }

    if (value && typeof value === "object") {
      return cuesFromCaptionValue(
        value.cues || value.items || value.text || value.content || "",
        lesson,
      );
    }

    if (!value || typeof value !== "string" || looksLikeCaptionUrl(value)) {
      return [];
    }

    return value.includes("-->")
      ? parseWebVtt(value)
      : captionFromPlainText(value, lesson.duration_seconds);
  }

  function inlineCaptionCues(lesson, language) {
    const cueCollections = [
      lesson.caption_tracks,
      lesson.subtitle_tracks,
      lesson.captions,
      lesson.caption_cues,
      lesson.subtitles,
      lesson.subtitle_cues,
    ];

    for (const collection of cueCollections) {
      const cues = cuesFromCaptionValue(captionTrackValue(collection, language), lesson);

      if (cues.length) {
        return cues;
      }
    }

    const textKeys = [
      `caption_${language}_text`,
      `captions_${language}_text`,
      `subtitle_${language}_text`,
      `subtitles_${language}_text`,
      `transcript_${language}`,
      language === "pt" ? "caption_text" : "",
      language === "pt" ? "captions_text" : "",
      language === "pt" ? "subtitle_text" : "",
      language === "pt" ? "subtitles_text" : "",
      language === "pt" ? "transcript" : "",
    ].filter(Boolean);

    for (const key of textKeys) {
      const cues = cuesFromCaptionValue(lesson[key], lesson);

      if (cues.length) {
        return cues;
      }
    }

    return [];
  }

  function captionUrl(lesson, language) {
    const trackCollections = [
      lesson.caption_tracks,
      lesson.subtitle_tracks,
      lesson.captions,
      lesson.subtitles,
    ];

    for (const collection of trackCollections) {
      const value = captionTrackValue(collection, language);

      if (typeof value === "string" && !value.includes("-->")) {
        return value;
      }

      if (value && typeof value === "object") {
        const source = value.url || value.src || value.href;

        if (source) {
          return source;
        }
      }
    }

    const urlKeys = [
      `caption_${language}_url`,
      `captions_${language}_url`,
      `subtitle_${language}_url`,
      `subtitles_${language}_url`,
      `vtt_${language}_url`,
      language === "pt" ? "caption_url" : "",
      language === "pt" ? "captions_url" : "",
      language === "pt" ? "subtitle_url" : "",
      language === "pt" ? "subtitles_url" : "",
      language === "pt" ? "vtt_url" : "",
    ].filter(Boolean);

    return urlKeys.map((key) => lesson[key]).find(Boolean) || "";
  }

  async function loadCaptionCues(lesson, language) {
    const inlineCues = inlineCaptionCues(lesson, language);

    if (inlineCues.length) {
      return inlineCues;
    }

    const source = captionUrl(lesson, language);

    if (source) {
      try {
        const response = await fetch(source, { cache: "no-store" });

        if (response.ok) {
          const text = await response.text();
          return String(text).includes("-->")
            ? parseWebVtt(text)
            : captionFromPlainText(text, lesson.duration_seconds);
        }
      } catch (error) {}
    }

    if (!canAutoGenerateCaptions(lesson)) {
      return [];
    }

    const generated = await api.generateLessonCaption(lesson.id, language);
    const generatedLesson = generated.lesson || {};
    Object.assign(lesson, generatedLesson);
    return cuesFromCaptionValue(generated.caption_text, lesson);
  }

  function captionNoticeLabel(language) {
    const labels = {
      pt: "portugues",
      en: "ingles",
      es: "espanhol",
    };

    return labels[language] || captionLanguage(language).label;
  }

  function hasCaptionSource(lesson, language) {
    return inlineCaptionCues(lesson, language).length > 0 || Boolean(captionUrl(lesson, language));
  }

  function canAutoGenerateCaptions(lesson) {
    return Boolean(
      api &&
        api.generateLessonCaption &&
        lesson &&
        lesson.id &&
        lesson.video_file,
    );
  }

  function versionedVideoUrl(source, lesson) {
    try {
      const url = normalizeProtectedVideoUrl(new URL(source, window.location.href));
      url.searchParams.set(
        "v",
        `${lesson.id || "lesson"}-${lesson.updated_at || lesson.created_at || "video"}`,
      );
      return url.toString();
    } catch (error) {
      return source;
    }
  }

  function normalizeProtectedVideoUrl(url) {
    if (!api || !api.API_BASE || !isProtectedVideoSource(url.pathname)) {
      return url;
    }

    const apiBase = new URL(api.API_BASE, window.location.origin);
    const apiPrefix = "/api/v1";

    if (!url.pathname.startsWith(apiPrefix)) {
      return url;
    }

    apiBase.pathname = `${apiBase.pathname.replace(/\/+$/, "")}${url.pathname.slice(
      apiPrefix.length,
    )}`;
    apiBase.search = url.search;
    return apiBase;
  }

  function isProtectedVideoSource(source) {
    return /\/api\/v1\/learning\/lessons\/\d+\/video\//.test(String(source || ""));
  }

  async function attachVideoSource(video, source, lesson, warning) {
    const url = versionedVideoUrl(source, lesson);

    if (!isProtectedVideoSource(url)) {
      video.removeAttribute("crossorigin");
      video.src = url;
      return;
    }

    try {
      const protectedUrl = new URL(url, window.location.href);

      if (activeVideoObjectUrl) {
        URL.revokeObjectURL(activeVideoObjectUrl);
        activeVideoObjectUrl = "";
      }

      warning.hidden = false;
      warning.textContent = "Validando acesso ao video...";

      if (api && api.checkProtectedVideoAccess) {
        await api.checkProtectedVideoAccess(protectedUrl.toString(), "Aluno");
      }

      video.crossOrigin = "use-credentials";
      video.src = protectedUrl.toString();
      video.load();
      warning.hidden = true;
    } catch (error) {
      warning.hidden = false;
      warning.textContent =
        error.message || "Nao foi possivel preparar o video protegido desta aula.";
    }
  }

  function iconButton(className, label, icon) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `lesson-video-control ${className}`;
    button.setAttribute("aria-label", label);
    button.title = label;
    button.innerHTML = `<i class="${icon}" aria-hidden="true"></i>`;
    return button;
  }

  function buildHtmlVideoPlayer(source, lesson) {
    const shell = document.createElement("div");
    shell.className = "lesson-video-player";

    const stage = document.createElement("div");
    stage.className = "lesson-video-stage";

    const video = document.createElement("video");
    video.className = "lesson-video-file";
    video.preload = "metadata";
    video.playsInline = true;

    const warning = document.createElement("p");
    warning.className = "lesson-video-warning";
    warning.hidden = true;
    warning.textContent =
      "Não foi possível exibir a imagem deste vídeo. Envie em MP4 H.264 ou aguarde a conversão do backend.";

    attachVideoSource(video, source, lesson, warning);

    const captions = document.createElement("div");
    captions.className = "lesson-video-captions";
    captions.hidden = true;
    captions.setAttribute("aria-live", "polite");

    const controls = document.createElement("div");
    controls.className = "lesson-video-controls";

    const playButton = iconButton("lesson-video-play", "Reproduzir vídeo", "fa-solid fa-play");
    const backButton = iconButton("lesson-video-back", "Voltar 5 segundos", "fa-solid fa-rotate-left");
    const forwardButton = iconButton(
      "lesson-video-forward",
      "Avançar 5 segundos",
      "fa-solid fa-rotate-right",
    );

    const time = document.createElement("span");
    time.className = "lesson-video-time";
    time.textContent = "0:00 / 0:00";

    const progress = document.createElement("input");
    progress.className = "lesson-video-progress";
    progress.type = "range";
    progress.min = "0";
    progress.max = "1000";
    progress.step = "1";
    progress.value = "0";
    progress.setAttribute("aria-label", "Progresso do vídeo");

    const rates = [0.75, 1, 1.25, 1.5, 1.75, 2];
    const speed = document.createElement("div");
    speed.className = "lesson-video-rate-menu";

    const speedButton = document.createElement("button");
    speedButton.type = "button";
    speedButton.className = "lesson-video-rate-button";
    speedButton.setAttribute("aria-label", "Velocidade do video");
    speedButton.setAttribute("aria-haspopup", "listbox");
    speedButton.setAttribute("aria-expanded", "false");
    speedButton.innerHTML =
      '<span>1x</span><i class="fa-solid fa-chevron-down" aria-hidden="true"></i>';

    const speedList = document.createElement("div");
    speedList.className = "lesson-video-rate-list";
    speedList.setAttribute("role", "listbox");
    speedList.hidden = true;

    const speedOptions = rates.map((rate) => {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "lesson-video-rate-option";
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", rate === 1 ? "true" : "false");
      option.textContent = `${rate}x`;
      option.addEventListener("click", () => {
        video.playbackRate = rate;
        speedButton.querySelector("span").textContent = `${rate}x`;
        speedOptions.forEach((item) => {
          item.setAttribute("aria-selected", item === option ? "true" : "false");
        });
        speedList.hidden = true;
        speedButton.setAttribute("aria-expanded", "false");
        speedButton.focus();
      });
      speedList.appendChild(option);
      return option;
    });

    speedButton.addEventListener("click", () => {
      const willOpen = speedList.hidden;

      speedList.hidden = !willOpen;
      speedButton.setAttribute("aria-expanded", willOpen ? "true" : "false");
    });
    speed.addEventListener("focusout", (event) => {
      if (event.relatedTarget && speed.contains(event.relatedTarget)) {
        return;
      }

      speedList.hidden = true;
      speedButton.setAttribute("aria-expanded", "false");
    });
    speed.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") {
        return;
      }

      speedList.hidden = true;
      speedButton.setAttribute("aria-expanded", "false");
      speedButton.focus();
    });
    speed.append(speedButton, speedList);

    const volume = document.createElement("div");
    volume.className = "lesson-video-volume";

    const muteButton = iconButton(
      "lesson-video-mute",
      "Silenciar video",
      "fa-solid fa-volume-high",
    );
    const volumeRange = document.createElement("input");
    volumeRange.className = "lesson-video-volume-range";
    volumeRange.type = "range";
    volumeRange.min = "0";
    volumeRange.max = "1";
    volumeRange.step = "0.05";
    volumeRange.value = String(video.volume);
    volumeRange.setAttribute("aria-label", "Volume do video");
    volume.append(muteButton, volumeRange);

    const captionsButton = iconButton(
      "lesson-video-caption-toggle",
      "Ativar legendas",
      "fa-solid fa-closed-captioning",
    );
    captionsButton.setAttribute("aria-pressed", "false");

    const captionLanguageMenu = document.createElement("div");
    captionLanguageMenu.className = "lesson-video-caption-language";

    const captionLanguageButton = document.createElement("button");
    captionLanguageButton.type = "button";
    captionLanguageButton.className = "lesson-video-caption-language-button";
    captionLanguageButton.setAttribute("aria-label", "Idioma da legenda");
    captionLanguageButton.setAttribute("aria-haspopup", "listbox");
    captionLanguageButton.setAttribute("aria-expanded", "false");
    captionLanguageButton.innerHTML =
      '<span>PT</span><i class="fa-solid fa-chevron-down" aria-hidden="true"></i>';

    const captionLanguageList = document.createElement("div");
    captionLanguageList.className = "lesson-video-caption-language-list";
    captionLanguageList.setAttribute("role", "listbox");
    captionLanguageList.hidden = true;

    const availableCaptionLanguages = captionLanguages.filter(
      (language) => hasCaptionSource(lesson, language.code) || canAutoGenerateCaptions(lesson),
    );
    const defaultCaptionLanguage = availableCaptionLanguages[0] || captionLanguages[0];
    let captionsEnabled = false;
    let selectedCaptionLanguage = defaultCaptionLanguage.code;
    let captionRequestId = 0;
    const captionCache = new Map();

    const captionLanguageOptions = availableCaptionLanguages.map((language) => {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "lesson-video-caption-language-option";
      option.setAttribute("role", "option");
      option.dataset.language = language.code;
      option.setAttribute(
        "aria-selected",
        language.code === selectedCaptionLanguage ? "true" : "false",
      );
      option.textContent = language.label;
      option.addEventListener("click", () => {
        captionsEnabled = true;
        selectCaptionLanguage(language.code, true);
      });
      captionLanguageList.appendChild(option);
      return option;
    });

    captionLanguageButton.addEventListener("click", () => {
      if (!availableCaptionLanguages.length) {
        return;
      }

      const willOpen = captionLanguageList.hidden;

      captionLanguageList.hidden = !willOpen;
      captionLanguageButton.setAttribute("aria-expanded", willOpen ? "true" : "false");
    });
    captionLanguageMenu.addEventListener("focusout", (event) => {
      if (event.relatedTarget && captionLanguageMenu.contains(event.relatedTarget)) {
        return;
      }

      captionLanguageList.hidden = true;
      captionLanguageButton.setAttribute("aria-expanded", "false");
    });
    captionLanguageMenu.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") {
        return;
      }

      captionLanguageList.hidden = true;
      captionLanguageButton.setAttribute("aria-expanded", "false");
      captionLanguageButton.focus();
    });
    captionLanguageMenu.append(captionLanguageButton, captionLanguageList);

    const fullscreenButton = iconButton(
      "lesson-video-fullscreen",
      "Abrir em tela cheia",
      "fa-solid fa-expand",
    );

    function syncPlayState() {
      const isPaused = video.paused || video.ended;
      playButton.setAttribute("aria-label", isPaused ? "Reproduzir vídeo" : "Pausar vídeo");
      playButton.title = isPaused ? "Reproduzir vídeo" : "Pausar vídeo";
      playButton.innerHTML = `<i class="fa-solid ${
        isPaused ? "fa-play" : "fa-pause"
      }" aria-hidden="true"></i>`;
    }

    function syncProgress() {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const current = Number.isFinite(video.currentTime) ? video.currentTime : 0;
      progress.value = duration ? String(Math.round((current / duration) * 1000)) : "0";
      time.textContent = `${formatVideoTime(current)} / ${formatVideoTime(duration)}`;
    }

    function seekBy(seconds) {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      video.currentTime = Math.min(Math.max(video.currentTime + seconds, 0), duration || 0);
      syncProgress();
    }

    playButton.addEventListener("click", () => {
      if (video.paused || video.ended) {
        video.play();
        return;
      }

      video.pause();
    });
    video.addEventListener("click", () => playButton.click());
    backButton.addEventListener("click", () => seekBy(-5));
    forwardButton.addEventListener("click", () => seekBy(5));
    progress.addEventListener("input", () => {
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      if (duration) {
        video.currentTime = (Number(progress.value) / 1000) * duration;
      }
    });
    function syncVolume() {
      const level = video.muted ? 0 : video.volume;
      const icon =
        level === 0 ? "fa-volume-xmark" : level < 0.5 ? "fa-volume-low" : "fa-volume-high";
      const label = level === 0 ? "Ativar volume" : "Silenciar video";

      volumeRange.value = String(level);
      muteButton.setAttribute("aria-label", label);
      muteButton.title = label;
      muteButton.innerHTML = `<i class="fa-solid ${icon}" aria-hidden="true"></i>`;
    }

    function fullscreenElement() {
      return (
        document.fullscreenElement ||
        document.webkitFullscreenElement ||
        document.msFullscreenElement ||
        null
      );
    }

    function isPlayerFullscreen() {
      const element = fullscreenElement();
      return (
        element === shell ||
        element === stage ||
        element === video ||
        Boolean(element && shell.contains(element)) ||
        Boolean(video.webkitDisplayingFullscreen)
      );
    }

    function syncFullscreenState() {
      const isFullscreen = isPlayerFullscreen();
      const label = isFullscreen ? "Sair da tela cheia" : "Abrir em tela cheia";
      fullscreenButton.setAttribute("aria-label", label);
      fullscreenButton.setAttribute("aria-pressed", isFullscreen ? "true" : "false");
      fullscreenButton.title = label;
      fullscreenButton.innerHTML = `<i class="fa-solid ${
        isFullscreen ? "fa-compress" : "fa-expand"
      }" aria-hidden="true"></i>`;
    }

    async function toggleFullscreen() {
      try {
        if (isPlayerFullscreen()) {
          const exit =
            document.exitFullscreen ||
            document.webkitExitFullscreen ||
            document.msExitFullscreen;

          if (exit) {
            await exit.call(document);
          } else if (video.webkitExitFullscreen) {
            video.webkitExitFullscreen();
          }
          syncFullscreenState();
          return;
        }

        const target =
          shell.requestFullscreen || shell.webkitRequestFullscreen || shell.msRequestFullscreen
            ? shell
            : video;
        const request =
          target.requestFullscreen ||
          target.webkitRequestFullscreen ||
          target.msRequestFullscreen;

        if (request) {
          await request.call(target);
        } else if (video.webkitEnterFullscreen) {
          video.webkitEnterFullscreen();
        }

        syncFullscreenState();
      } catch (error) {
        warning.hidden = false;
        warning.textContent = "Não foi possível alternar a tela cheia neste navegador.";
      }
    }

    function setCaptionNotice(message) {
      captions.classList.add("is-notice");
      captions.textContent = message;
      captions.hidden = false;
    }

    function setCaptionControlsState() {
      const language = captionLanguage(selectedCaptionLanguage);
      const hasCaptions = availableCaptionLanguages.length > 0;
      const toggleLabel = !hasCaptions
        ? "Sem legendas cadastradas"
        : captionsEnabled
          ? "Desativar legendas"
          : "Ativar legendas";

      captionsButton.classList.toggle("is-active", captionsEnabled);
      captionsButton.setAttribute("aria-pressed", captionsEnabled ? "true" : "false");
      captionsButton.setAttribute("aria-label", toggleLabel);
      captionsButton.disabled = !hasCaptions;
      captionsButton.title = toggleLabel;
      captionLanguageButton.querySelector("span").textContent = language.shortLabel;
      captionLanguageButton.disabled = !hasCaptions;
      captionLanguageButton.title = hasCaptions ? `Legenda: ${language.label}` : toggleLabel;
      captionLanguageMenu.hidden = !hasCaptions;
      captionLanguageOptions.forEach((option) => {
        option.setAttribute(
          "aria-selected",
          option.dataset.language === selectedCaptionLanguage ? "true" : "false",
        );
      });
    }

    function syncCaptions() {
      if (!captionsEnabled) {
        captions.hidden = true;
        return;
      }

      const cues = captionCache.get(selectedCaptionLanguage) || [];

      if (!cues.length) {
        setCaptionNotice(
          `Legenda em ${captionNoticeLabel(selectedCaptionLanguage)} ainda nao cadastrada.`,
        );
        return;
      }

      const current = Number.isFinite(video.currentTime) ? video.currentTime : 0;
      const cue = cues.find((item) => current >= item.start && current <= item.end);

      if (!cue) {
        captions.hidden = true;
        return;
      }

      captions.classList.remove("is-notice");
      captions.textContent = cue.text;
      captions.hidden = false;
    }

    async function ensureCaptionLanguageLoaded(language) {
      if (captionCache.has(language)) {
        return;
      }

      const requestId = ++captionRequestId;
      setCaptionNotice(`Carregando legenda em ${captionNoticeLabel(language)}...`);
      try {
        captionCache.set(language, await loadCaptionCues(lesson, language));
      } catch (error) {
        captionCache.set(language, []);
        setCaptionNotice(error.message || "Nao foi possivel gerar a legenda automatica.");
        return;
      }

      if (requestId === captionRequestId) {
        syncCaptions();
      }
    }

    function selectCaptionLanguage(language, shouldFocus) {
      if (!availableCaptionLanguages.some((item) => item.code === language)) {
        return;
      }

      selectedCaptionLanguage = language;
      captionLanguageList.hidden = true;
      captionLanguageButton.setAttribute("aria-expanded", "false");
      setCaptionControlsState();

      if (captionsEnabled) {
        ensureCaptionLanguageLoaded(language);
      }

      if (shouldFocus) {
        captionLanguageButton.focus();
      }
    }

    captionsButton.addEventListener("click", () => {
      if (!availableCaptionLanguages.length) {
        setCaptionNotice("Esta aula ainda nao tem legendas cadastradas.");
        return;
      }

      captionsEnabled = !captionsEnabled;
      setCaptionControlsState();

      if (captionsEnabled) {
        ensureCaptionLanguageLoaded(selectedCaptionLanguage);
        return;
      }

      syncCaptions();
    });

    muteButton.addEventListener("click", () => {
      if (video.muted || video.volume === 0) {
        video.muted = false;
        if (video.volume === 0) {
          video.volume = 0.7;
        }
      } else {
        video.muted = true;
      }

      syncVolume();
    });
    volumeRange.addEventListener("input", () => {
      video.volume = Number(volumeRange.value);
      video.muted = video.volume === 0;
      syncVolume();
    });
    fullscreenButton.addEventListener("click", toggleFullscreen);
    ["fullscreenchange", "webkitfullscreenchange", "msfullscreenchange"].forEach((eventName) => {
      document.addEventListener(eventName, syncFullscreenState);
    });
    video.addEventListener("webkitbeginfullscreen", syncFullscreenState);
    video.addEventListener("webkitendfullscreen", syncFullscreenState);
    video.addEventListener("loadedmetadata", syncProgress);
    video.addEventListener("loadeddata", () => {
      warning.hidden = true;
    });
    video.addEventListener("canplay", () => {
      warning.hidden = true;
    });
    video.addEventListener("timeupdate", syncProgress);
    video.addEventListener("timeupdate", syncCaptions);
    video.addEventListener("seeked", syncCaptions);
    video.addEventListener("play", syncPlayState);
    video.addEventListener("pause", syncPlayState);
    video.addEventListener("ended", syncPlayState);
    video.addEventListener("volumechange", syncVolume);
    video.addEventListener("error", () => {
      warning.hidden = false;
      syncPlayState();
    });

    stage.append(video, captions, warning);
    controls.append(
      playButton,
      backButton,
      forwardButton,
      progress,
      time,
      speed,
      volume,
      captionsButton,
      captionLanguageMenu,
      fullscreenButton,
    );
    shell.append(stage, controls);
    shell.setAttribute("aria-label", `Player da aula ${lesson.title}`);
    syncPlayState();
    syncVolume();
    syncFullscreenState();
    setCaptionControlsState();
    return shell;
  }

  function renderPlayer(lesson) {
    const source = lesson.video_source_url || lesson.video_url || "";
    const completed = isLessonCompleted(lesson);
    player.classList.toggle("has-media", Boolean(source));

    if (activeVideoObjectUrl) {
      URL.revokeObjectURL(activeVideoObjectUrl);
      activeVideoObjectUrl = null;
    }

    player.replaceChildren();

    if (source) {
      const embed = youtubeEmbedUrl(source);

      if (embed) {
        const iframe = document.createElement("iframe");
        iframe.className = "lesson-video-frame";
        iframe.src = embed;
        iframe.title = lesson.title;
        iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
        iframe.allowFullscreen = true;
        player.appendChild(iframe);
      } else {
        player.appendChild(buildHtmlVideoPlayer(source, lesson));
      }
    } else {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-label", "Reproduzir aula");
      player.appendChild(button);
    }

    const copy = document.createElement("div");
    copy.className = source ? "player-copy" : "";

    const title = document.createElement("h2");
    title.textContent = lesson.title;

    const text = document.createElement("p");
    text.textContent = `${lesson.topic || "Aula selecionada"} - ${secondsToLabel(
      lesson.duration_seconds,
    )}`;

    const progressMessage = document.createElement("p");
    progressMessage.className = "lesson-progress-feedback";
    progressMessage.setAttribute("role", "status");
    progressMessage.setAttribute("aria-live", "polite");
    progressMessage.textContent = completed
      ? `Progresso salvo: ${calculateCourseProgress()}% do curso concluído.`
      : "";

    const completeButton = document.createElement("button");
    completeButton.type = "button";
    completeButton.className = "lesson-complete-button";
    completeButton.disabled = completed;
    completeButton.innerHTML = completed
      ? '<i class="fa-solid fa-check"></i> Aula concluída'
      : '<i class="fa-regular fa-circle-check"></i> Marcar como concluída';
    completeButton.addEventListener("click", markSelectedLessonComplete);

    copy.append(title, text, completeButton, progressMessage);
    player.appendChild(copy);
  }

  async function markSelectedLessonComplete() {
    const lesson = activeLessons[selectedLessonIndex];

    if (!lesson || isLessonCompleted(lesson)) {
      return;
    }

    if (!api || !api.updateLessonProgress || String(lesson.id).startsWith("fallback-")) {
      completedLessons.add(String(lesson.id));
      refreshLessonCompletionUI();
      renderPlayer(lesson);
      return;
    }

    try {
      await api.updateLessonProgress(lesson.id, {
        watched_seconds: lesson.duration_seconds || 0,
        completed: true,
      });
      completedLessons.add(String(lesson.id));
      refreshLessonCompletionUI();
      renderPlayer(lesson);
    } catch (error) {
      const button = player.querySelector(".lesson-complete-button");
      if (button) {
        button.textContent = error.message || "Não foi possível salvar o progresso";
      }
    }
  }

  function renderPlayerNotice(titleText, message) {
    player.classList.remove("has-media");
    player.replaceChildren();

    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-label", titleText);

    const copy = document.createElement("div");
    const title = document.createElement("h2");
    const text = document.createElement("p");

    title.textContent = titleText;
    text.textContent = message;

    copy.append(title, text);
    player.append(button, copy);
  }

  function selectLesson(index) {
    const lesson = activeLessons[index];

    if (!lesson) {
      return;
    }

    selectedLessonIndex = index;

    Array.from(sidebarList.children).forEach((item, itemIndex) => {
      const isSelected = itemIndex === index;
      item.classList.toggle("active", isSelected);
      item.setAttribute("aria-current", isSelected ? "true" : "false");
    });

    renderPlayer(lesson);
    player.classList.remove("is-switching");
    void player.offsetWidth;
    player.classList.add("is-switching");
  }

  function renderLessons(lessons, emptyState) {
    activeLessons = Array.isArray(lessons) ? lessons : [];
    sidebarList.replaceChildren();

    if (!activeLessons.length) {
      const title = emptyState?.title || "Nenhuma aula publicada";
      const text = emptyState?.text || "Quando o professor publicar, a aula aparecera aqui.";
      const empty = document.createElement("li");
      empty.className = "active";
      empty.innerHTML = `<span></span><div><h3>${title}</h3><p>${text}</p></div>`;
      sidebarList.appendChild(empty);
      renderPlayerNotice(title, text);
      return;
    }

    activeLessons.forEach((lesson, index) => {
      const item = document.createElement("li");
      item.tabIndex = 0;
      item.setAttribute("role", "button");
      item.setAttribute("aria-current", index === 0 ? "true" : "false");
      item.classList.toggle("active", index === 0);
      item.classList.toggle("is-completed", isLessonCompleted(lesson));

      const marker = document.createElement("span");
      const copy = document.createElement("div");
      const title = document.createElement("h3");
      const duration = document.createElement("p");

      title.textContent = lesson.title;
      duration.textContent = lesson.topic
        ? `${lesson.topic} - ${secondsToLabel(lesson.duration_seconds)}`
        : secondsToLabel(lesson.duration_seconds);

      copy.append(title, duration);
      item.append(marker, copy);
      item.addEventListener("click", () => selectLesson(index));
      item.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") {
          return;
        }

        event.preventDefault();
        selectLesson(index);
      });
      sidebarList.appendChild(item);
    });

    selectLesson(0);
    refreshLessonCompletionUI();
  }

  function setQuestionFeedback(message, isError) {
    if (!questionFeedback) {
      return;
    }

    questionFeedback.textContent = message;
    questionFeedback.classList.toggle("is-error", Boolean(isError));
  }

  function ticketBelongsToCourse(ticket) {
    if (!activeCourse || !ticket.course) {
      return false;
    }

    return (
      ticket.course.id === activeCourse.id ||
      normalizeText(ticket.course.title) === normalizeText(activeCourse.title)
    );
  }

  function renderStudentTickets(tickets) {
    if (!ticketList) {
      return;
    }

    ticketList.replaceChildren();

    if (!tickets.length) {
      const empty = document.createElement("article");
      empty.className = "student-ticket";
      empty.innerHTML = "<strong>Nenhuma dúvida enviada</strong><p>Envie uma dúvida para o professor acompanhar.</p>";
      ticketList.appendChild(empty);
      return;
    }

    tickets.forEach((ticket) => {
      const card = document.createElement("article");
      card.className = "student-ticket";
      const lastMessage = ticket.messages && ticket.messages[ticket.messages.length - 1];
      const answered = ticket.status === "answered" || ticket.status === "resolved";

      card.innerHTML = `
        <strong>${escapeHTML(ticket.subject)}</strong>
        <p class="${answered ? "answered" : ""}">${answered ? "Respondido" : "Aberto"}</p>
        <p>${escapeHTML(lastMessage ? lastMessage.content : "Aguardando resposta.")}</p>
      `;
      ticketList.appendChild(card);
    });
  }

  async function loadStudentTickets() {
    if (!api || !activeCourse) {
      return;
    }

    try {
      const tickets = await api.listSupportTickets("Aluno");
      renderStudentTickets(tickets.filter(ticketBelongsToCourse));
    } catch (error) {
      renderStudentTickets([]);
    }
  }

  function initQuestionForm() {
    if (!questionForm || !api) {
      return;
    }

    questionForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      let subject = questionSubject ? questionSubject.value.trim() : "";
      let content = questionContent ? questionContent.value.trim() : "";

      try {
        subject = cleanTextInput(subject, {
          fieldName: "titulo da duvida",
          maxLength: 120,
          required: true,
        });
        content = cleanTextInput(content, {
          fieldName: "mensagem da duvida",
          maxLength: 2000,
          multiline: true,
          required: true,
        });
      } catch (error) {
        setQuestionFeedback(error.message || "Revise a duvida antes de enviar.", true);
        return;
      }

      if (!subject || !content) {
        setQuestionFeedback("Preencha o título e a dúvida.", true);
        return;
      }

      setQuestionFeedback("Enviando dúvida...", false);

      try {
        if (activeCourse && activeCourse.slug) {
          await api.enrollCourse(activeCourse.slug);
        }

        await api.createSupportTicket({
          courseId: activeCourse && activeCourse.id,
          subject,
          content,
        });
        questionForm.reset();
        setQuestionFeedback("Duvida enviada para o professor.", false);
        await loadStudentTickets();
      } catch (error) {
        setQuestionFeedback(error.message || "Não foi possível enviar a dúvida.", true);
      }
    });
  }

  async function initCourse() {
    if (!api) {
      activeCourse = fallbackCourse;
      activeLessons = [];
      updateCourseHeader(activeCourse, activeLessons);
      renderLessons(activeLessons, {
        title: "Aulas indisponiveis",
        text: "O backend precisa estar ativo para carregar as videoaulas.",
      });
      initQuestionForm();
      return;
    }

    activeCourse = fallbackCourse;
    updateCourseHeader(activeCourse, []);
    renderLessons([], {
      title: "Carregando aulas...",
      text: "Consultando as vídeo aulas publicadas no backend.",
    });

    try {
      activeCourse = await api.getCourseBySlug(requestedCourse);
      activeLessons = flattenLessons(activeCourse);
      updateCourseHeader(activeCourse, activeLessons);
      renderLessons(activeLessons);

      try {
        if (activeCourse.slug && api.enrollCourse) {
          readCompletedLessons(await api.enrollCourse(activeCourse.slug));
          refreshLessonCompletionUI();
        }

        await loadStudentTickets();
      } catch (syncError) {
        setQuestionFeedback(
          syncError.message ||
            "Aulas carregadas, mas nao foi possivel sincronizar seu progresso. Entre novamente se precisar enviar duvidas.",
          true,
        );
      }
    } catch (error) {
      activeCourse = fallbackCourse;
      updateCourseHeader(activeCourse, []);
      renderLessons([], {
        title: "Aulas indisponíveis",
        text: "Não foi possível carregar as vídeo aulas no backend.",
      });
      setQuestionFeedback("Backend indisponivel; aulas nao foram carregadas.", true);
    }

    initQuestionForm();
  }

  initCourse();
})();
