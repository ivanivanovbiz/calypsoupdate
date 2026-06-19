import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import svgr from "vite-plugin-svgr";


// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), svgr()],
  build: {
    // Чуть более консервативная цель, чтобы сборка корректно работала
    // в большем количестве браузеров
    target: 'es2017',
    sourcemap: false,
  },
})
