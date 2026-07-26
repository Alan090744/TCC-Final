(function () {
  const filterButtons = Array.from(
    document.querySelectorAll(".filters button"),
  );
  const grid = document.querySelector(".course-grid");
  const cards = Array.from(
    document.querySelectorAll(".courses-preview .course-card"),
  );

  if (!filterButtons.length || !grid || !cards.length) {
    return;
  }

  const matchers = {
    todos: () => true,
    "front-end": (text) =>
      /html|css|javascript|react|typescript|tailwind/.test(text),
    "back-end": (text) =>
      /node|express|python|django|sql|mongodb|banco/.test(text),
    "ui/ux design": (text) => /figma|ux|ui|design|prototyping/.test(text),
  };

  function normalize(text) {
    return text.trim().toLowerCase();
  }

  function getCourseSlug(title) {
    return normalize(title)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  }

  cards.forEach((card) => {
    const title = card.querySelector("h3");
    const link = card.querySelector('a[href="pagina3.html"]');

    if (title && link) {
      link.href = `pagina3.html?curso=${getCourseSlug(title.textContent)}`;
    }
  });

  function animateGrid() {
    grid.classList.remove("is-filtering");
    void grid.offsetWidth;
    grid.classList.add("is-filtering");
  }

  function applyFilter(button) {
    const filter = normalize(button.textContent);
    const matches = matchers[filter] || matchers.todos;

    filterButtons.forEach((item) => {
      item.classList.toggle("active", item === button);
      item.setAttribute("aria-pressed", item === button ? "true" : "false");
    });

    cards.forEach((card) => {
      const shouldShow = matches(normalize(card.textContent));
      card.classList.toggle("is-filtered-out", !shouldShow);
    });

    animateGrid();
  }

  filterButtons.forEach((button) => {
    button.type = "button";
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => applyFilter(button));
  });

  applyFilter(filterButtons[0]);
})();
