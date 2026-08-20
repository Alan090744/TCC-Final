(function () {
  const root = document.documentElement;
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const saveData = Boolean(connection && connection.saveData);
  const mobileViewport = window.innerWidth <= 760;
  const limitedHardware =
    (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
    (navigator.deviceMemory && navigator.deviceMemory <= 4);
  function shouldSkipVideo() {
    return (
      prefersReducedMotion ||
      root.classList.contains("cps-a11y-reduced-motion") ||
      saveData ||
      mobileViewport
    );
  }

  if (prefersReducedMotion) {
    root.classList.add("prefers-reduced-motion");
  }

  if (limitedHardware) {
    root.classList.add("is-low-power");
  }

  if (saveData) {
    root.classList.add("is-data-saver");
  }

  if (mobileViewport) {
    root.classList.add("is-mobile-viewport");
  }

  function loadVideo(video) {
    if (video.dataset.videoReady || !video.dataset.src || shouldSkipVideo()) {
      return;
    }

    const source = document.createElement("source");
    source.src = video.dataset.src;
    source.type = "video/mp4";
    video.append(source);
    video.dataset.videoReady = "true";
    video.load();

    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        video.removeAttribute("data-video-ready");
      });
    }
  }

  function unloadVideo(video) {
    if (!video || !video.dataset.videoReady) {
      return;
    }

    video.pause();
    video.removeAttribute("data-video-ready");
    video.querySelectorAll("source").forEach((source) => source.remove());
    video.load();
  }

  function playVideo(video) {
    if (!video || shouldSkipVideo() || !video.dataset.videoReady) {
      return;
    }

    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {});
    }
  }

  function pauseVideo(video) {
    if (video && !video.paused) {
      video.pause();
    }
  }

  function controlHeroVideo(heroVideo) {
    const hero = document.querySelector(".hero");

    if (!heroVideo || !hero || shouldSkipVideo()) {
      return;
    }

    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          const isVisible = Boolean(entry && entry.intersectionRatio > 0.35);

          if (isVisible) {
            playVideo(heroVideo);
            return;
          }

          pauseVideo(heroVideo);
        },
        { threshold: [0, 0.35, 1] },
      );

      observer.observe(hero);
    }

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        pauseVideo(heroVideo);
        return;
      }

      playVideo(heroVideo);
    });
  }

  function loadDecorativeVideos() {
    const videos = Array.from(document.querySelectorAll("video[data-src]"));
    const heroVideo = document.querySelector(".hero-video[data-src]");

    if (heroVideo) {
      loadVideo(heroVideo);
      controlHeroVideo(heroVideo);
    }

    const lazyVideos = videos.filter((video) => video !== heroVideo);
    if (!("IntersectionObserver" in window)) {
      lazyVideos.forEach(loadVideo);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            loadVideo(entry.target);
            playVideo(entry.target);
            return;
          }

          unloadVideo(entry.target);
        });
      },
      { rootMargin: "160px" },
    );

    lazyVideos.forEach((video) => observer.observe(video));
  }

  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(loadDecorativeVideos, { timeout: 1800 });
  } else {
    window.setTimeout(loadDecorativeVideos, 900);
  }
})();
