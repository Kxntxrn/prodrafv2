import { defineConfig } from 'vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import babel from '@rolldown/plugin-babel';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), babel({ presets: [reactCompilerPreset()] })],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-firebase-firestore',
              test: /node_modules[\\/]@firebase[\\/]firestore/,
              priority: 30,
            },
            {
              name: 'vendor-firebase-auth',
              test: /node_modules[\\/]@firebase[\\/]auth/,
              priority: 25,
            },
            {
              name: 'vendor-firebase-core',
              test: /node_modules[\\/](?:firebase|@firebase)/,
              priority: 20,
            },
            {
              name: 'vendor-react',
              test: /node_modules[\\/](?:react|react-dom|scheduler)/,
              priority: 15,
            },
          ],
        },
      },
    },
  },
});
