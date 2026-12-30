# 续途 XUTU 完整资料包

本资料包包含 2026-12-30 的可运行版本与全部项目资料：

- `src/`：消费者端、商家端、快递公司端及运营工作台源码
- `public/`：品牌图片、商品照片、3D 渲染图和其他静态素材
- `scripts/`：自动截图、浏览器检查、3D 渲染与优化脚本
- `figma-plugin/`：Figma 导入相关插件资料
- `dist/`：已通过构建的可部署静态版本
- `shots/`：当前项目截图和页面总览
- `AGENTS.md`、`HANDOFF-BIZ.md`、`PRODUCT.md`：产品、业务规则与交接说明
- `package.json`、`package-lock.json`、`tsconfig.json`、`vite.config.ts`：工程配置

`node_modules/` 和临时目录 `tmp/` 未收入压缩包；它们不是源资料，可在项目目录执行 `npm install` 恢复。

## 本地运行

```bash
npm install
npm run dev -- --host 127.0.0.1 --port 3001
```

## 验证

```bash
npx tsc --noEmit
npm test -- --run
npm run build
```

本次打包前已通过 76 项测试和生产构建。

## 首页归还进度修复

首页此前只读取“待归还、网点确认中、已签收”的包装，忽略“运输中”状态。当其他包装完成归还后，即使仍有在途包装也会错误显示空状态。现在首页包含完整五步进度：运输中、已签收、待归还、网点确认、归还成功。
