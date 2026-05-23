import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ command }) => ({
  plugins: [react()],
  base: command === 'build' ? '/prompt-factory/' : '/',
  server: {
    port: 5200,
  },
}))
