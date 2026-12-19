
const themeButton = document.getElementById("theme-toggle");
const root = document.documentElement;

const applyTheme = (isDark) => {
    root.classList.toggle("dark", isDark);
    themeButton.textContent = isDark ? "☀️ Light" : "🌙 Dark";
    themeButton.setAttribute("aria-pressed", String(isDark));
    themeButton.setAttribute(
        "aria-label",
        isDark ? "Cambiar a tema claro" : "Cambiar a tema oscuro"
    );
};

const savedTheme = localStorage.getItem("theme");
const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
applyTheme(savedTheme ? savedTheme === "dark" : prefersDark);

themeButton.addEventListener("click", () => {
    const isDark = !root.classList.contains("dark");
    applyTheme(isDark);
    localStorage.setItem("theme", isDark ? "dark" : "light");
});
