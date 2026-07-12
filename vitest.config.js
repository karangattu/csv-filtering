import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
    plugins: [react()],
    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src'),
        },
    },
    test: {
        globals: true,
        environment: 'node',
        include: ['tests/unit/**/*.{test,spec}.{js,jsx}'],
        environmentMatchGlobs: [
            ['tests/unit/hooks/**', 'jsdom'],
            ['tests/unit/components/**', 'jsdom'],
        ],
        coverage: {
            provider: 'v8',
            include: ['src/lib/**', 'src/hooks/**'],
            exclude: ['src/hooks/useToast.jsx', 'src/hooks/useFocusTrap.js'],
        },
    },
});
