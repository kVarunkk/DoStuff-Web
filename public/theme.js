// Before the first paint, and a file of its own: the Content-Security-Policy allows no inline scripts.
let theme = null
try {
  theme = localStorage.getItem("theme")
} catch {
  // storage is blocked: follow the system
}
if (theme !== "dark" && theme !== "light") theme = matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"
document.documentElement.dataset.theme = theme
