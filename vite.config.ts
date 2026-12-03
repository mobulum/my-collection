import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
    base: '/',
    plugins: [react(), tailwindcss()],
    server: {
        allowedHosts: ['localhost-vite.mobulum.space', 'my-collection.mobulum.com', 'my-collection.github.io'],
    },
    build: {
        rolldownOptions: {
            output: {
                codeSplitting: {
                    groups: [
                        {
                            name: 'react-vendor',
                            test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                        },
                        {
                            name: 'i18n-vendor',
                            test: /[\\/]node_modules[\\/](i18next|react-i18next|i18next-browser-languagedetector)[\\/]/,
                        },
                        {
                            name: 'data-vendor',
                            test: /[\\/]node_modules[\\/](dexie|papaparse)[\\/]/,
                        },
                    ],
                },
            },
        },
    },
})
