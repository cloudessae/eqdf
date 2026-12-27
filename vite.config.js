import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './', // Ensures assets load correctly in the Android wrapper
  // Everything in one script. Separate parts are loaded when first needed, and by then
  // a new version may have replaced them, which breaks pages that are already open.
  build: { rolldownOptions: { output: { codeSplitting: false } } },
})