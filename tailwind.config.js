/** @type {import('tailwindcss').Config} */
module.exports = {
  // Class Tailwind juga dipakai di dalam file JS (innerHTML), jadi folder js ikut dipindai
  content: ["./*.html", "./js/**/*.js"],
  theme: { extend: {} },
  plugins: [],
}
