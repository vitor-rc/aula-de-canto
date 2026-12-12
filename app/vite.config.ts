import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Assets relativos: o build estático funciona em qualquer pasta/host.
  base: './',
  plugins: [react()],
})
