import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';

// 开发环境代理目标，默认指向已上线的后端服务 api.llylq.cn
const apiProxyTarget = process.env.API_PROXY_TARGET || 'https://api.llylq.cn';

/**
 * frontend 构建配置（Rsbuild + React 19 + Tailwind CSS 4）
 * - 开发端口：8189
 * - 路径别名：@ → ./src
 * - 本地开发代理：/api 与 /health 转发至 api.llylq.cn，规避浏览器跨域限制
 */
export default defineConfig({
  plugins: [pluginReact()],
  source: {
    entry: { index: './src/main.tsx' },
  },
  resolve: {
    alias: {
      '@': './src',
    },
  },
  server: {
    port: 8189,
    proxy: {
      '/api': {
        target: apiProxyTarget,
        changeOrigin: true,
        secure: true,
      },
      '/health': {
        target: apiProxyTarget,
        changeOrigin: true,
        secure: true,
      },
    },
  },
  html: {
    template: './index.html',
  },
  output: {
    distPath: {
      // 构建产物直接输出至仓库根目录 web/，供服务器 Nginx 托管部署
      root: '../web',
    },
    // 输出目录位于 frontend/ 之外，显式开启清理以避免旧版静态资源残留
    cleanDistPath: true,
  },
});
