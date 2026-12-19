
const themeButton = document.getElementById("theme-toggle");

themeButton.addEventListener("click", () => {

    document.documentElement.classList.toggle("dark");

    const isDark = document.documentElement.classList.contains("dark");

    themeButton.textContent = isDark ? "☀️ Light" : "🌙 Dark";

});
