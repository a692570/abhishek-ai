import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://abhisheksharma.si',
  base: '/',
  server: { host: true, port: 4321 },
});
