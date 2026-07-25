/**
 * Keep the frontend self-contained. Without this file Vite walks up to the
 * Downloads-level PostCSS config, which belongs to another project and
 * requires Tailwind packages this app does not use.
 */
module.exports = {
  plugins: {},
}
