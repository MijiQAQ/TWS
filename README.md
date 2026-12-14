# TWS 动画合成台

纯静态网页，使用浏览器 WebCodecs 在本机合成 1440 × 1400 H.264 MP4。视频不会上传。推荐使用支持 H.264 和 AAC 编码的桌面 Chrome 或 Edge。

选择本地视频，选择完整过渡（285 帧）或结尾循环（160 帧），设置起点和时长（0.5 至 60 秒，不能超过视频剩余长度）。每次按顺序播放一遍全部素材。可选居中裁切或黑边适配。导出完成后点击下载。音频不兼容时可以取消保留音频。

## 发布

将 index.html、style.css、app.js、frames.json、vendor 和两个 vivo 素材目录按原结构放在仓库根目录。GitHub Pages 选择 main 分支根目录，无需构建。发布前确认有权公开分发素材。

## 本地预览

本机安装 uv 后可双击启动网页.cmd，也可在项目目录运行 python -m http.server 8767 --bind 127.0.0.1 并打开 http://127.0.0.1:8767/ 。静态服务只提供文件。直接双击 HTML 可能被浏览器拦截模块和素材清单。线上使用 HTTPS。

## 依赖

vendor/mediabunny.js 来自 [Mediabunny 1.66.7](https://www.npmjs.com/package/mediabunny/v/1.66.7) 的 dist/bundles/mediabunny.min.mjs，未修改。源码在同版本 npm 包的 src 目录，许可证见 vendor/LICENSE。更新素材时同步修改 frames.json 中按播放顺序排列的相对路径。
