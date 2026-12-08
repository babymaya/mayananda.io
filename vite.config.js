import { resolve } from 'path';

// Multi-page. Every entry listed here becomes its own HTML file in dist/ —
// without this Vite only builds index.html and the other pages 404 after deploy.
export default {
    base: '/',
    build: {
        assetsDir: 'assets',
        rollupOptions: {
            input: {
                main: resolve(process.cwd(), 'index.html'),
                games: resolve(process.cwd(), 'games.html'),
                laser: resolve(process.cwd(), 'laser.html'),
                ue5: resolve(process.cwd(), 'ue5.html'),
                shaders: resolve(process.cwd(), 'shaders.html'),
                houdini: resolve(process.cwd(), 'houdini.html'),
                houdiniAi: resolve(process.cwd(), 'houdini-ai.html'),
                houdiniComfyui: resolve(process.cwd(), 'houdini-comfyui.html'),
                houdiniRender: resolve(process.cwd(), 'houdini-render.html'),
                houdiniPrint: resolve(process.cwd(), 'houdini-print.html'),
            },
        },
    },
};
