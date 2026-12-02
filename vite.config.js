import { resolve } from 'node:path'
import handlebars from 'vite-plugin-handlebars'

export default {
  build: {
    // Keep Vite 7's browser support when using Vite 8.
    target: ['chrome107', 'edge107', 'firefox104', 'safari16']
  },
  plugins: [
    handlebars({
      partialDirectory: resolve(import.meta.dirname, 'src/partials')
    })
  ]
}
