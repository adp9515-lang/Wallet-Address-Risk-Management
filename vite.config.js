import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Vite does not read PORT on its own. Honouring it here lets a launcher
    // assign a free port instead of failing when 5173 is already taken.
    port: Number(process.env.PORT) || 5173,
  },
});
