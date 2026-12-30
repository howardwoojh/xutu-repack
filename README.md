# 续途 XUTU · 循环快递包装 App

续途是一个循环快递包装回收服务的可点击前端原型，包含消费者端、商家端、快递公司端和运营端。地图、网点、订单、积分和环保数据均为本地模拟数据，不代表真实业务数据。

## 在线体验

[打开续途 App](https://howardwoojh.github.io/xutu-repack/)

## 无需安装的离线版

下载 [`portable/XUTU-Repack-Portable.html`](portable/XUTU-Repack-Portable.html)，双击即可在浏览器打开。图片、字体、样式和程序均已打包进这一个 HTML 文件，无需 Node.js 或网络连接。

## 本地开发

需要 Node.js 20 或更新版本。

```bash
npm install
npm run dev
```

其他命令：

```bash
npm test              # 运行规则与业务测试
npm run build         # 构建静态站到 dist/
npm run build:portable # 生成单文件离线版
```

项目使用 HashRouter，因此静态托管和本地单文件版本都能保持页面跳转。

## 主要目录

- `src/`：React、TypeScript 源码
- `public/`：续途 3D 物件和本地商品照片
- `scripts/`：检查脚本、Figma 导出和 Blender 渲染脚本
- `figma-plugin/`、`figma-xutu/`：Figma 可编辑页面与插件资料
- `docs/`：GitHub Pages 静态部署文件
- `portable/`：可直接双击打开的单文件 HTML

更完整的项目约定和页面说明见 [`AGENTS.md`](AGENTS.md) 与 [`PRODUCT.md`](PRODUCT.md)。
