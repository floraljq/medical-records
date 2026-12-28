# 个人就诊档案

独立静态前端。数据源是 Gitee 私有仓库默认分支根目录的 records.json 和 cases/。登录需要完整 HTTPS 仓库地址和个人 Access Token。仓库所有者从地址解析。不要将凭证写入代码、环境变量、Actions 或网址。

## 本地运行

推荐 Node.js 24 和 npm。在项目根目录执行

```sh
npm ci
npm test
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

在电脑浏览器访问 http://127.0.0.1:4173/ 。直接双击 HTML 可能无法加载模块。修改代码时可用 npm run dev。正式访问请使用受信任的 HTTPS 站点。

## 发布到 GitHub Pages

1. 使用一个独立的前端仓库，只推送源码包中的文件，包括隐藏目录 .github/workflows。保留 package-lock.json。不要把 Gitee 数据仓库或任何真实档案、备份、清单、凭证放入 GitHub。
2. 在仓库 Settings → Pages → Build and deployment 中把 Source 选为 GitHub Actions，开启 Enforce HTTPS。
3. 推送到 main 或 master，或在 Actions 页面手动执行 Publish visit archive。流程安装锁定依赖、运行测试、编译并检查静态文件，仅上传 dist。发布地址见 deploy 步骤。相对资源路径和 #archive 路由支持项目子路径。
4. 先用不含真实医疗信息的 Gitee 测试私仓验收。确认登录、附件预览、编辑时合并冲突、带附件单次提交、删除、两种导出和刷新退出。仅在验证通过后连接个人仓库。

可用以下内容初始化独立的空测试仓库，作为根目录 records.json。请勿用它覆盖已有文件。

```json
{"lastUpdateTime":"2026-01-01T00:00:00.000Z","cases":[]}
```

## 使用边界

- 旧五值评级文件只读。启用写入前按数据格式 v2 完成迁移，核对 Gitee 是否在本地备份后发生过变更。旧版网页不能回写新版文件。
- 使用最小必要权限的 Token。读取和写入使用 Authorization 请求头，先尝试 token，认证失败或私仓不可见时再尝试 Bearer。浏览器需要 Gitee 允许对应来源和预检请求。没有 URL 凭证降级。应用不主动持久化连接信息或医疗数据。若浏览器或密码管理器提示保存，请拒绝。浏览器扩展、开发者工具和用户主动下载的文件由设备管理。
- 菜单里的刷新数据保持登录，浏览器整页刷新、退出、关闭后重新连接。附件按当前快照读取。并发编辑按字段合并，冲突提示中确定使用本次值，取消保留远端值。若提交结果仍未确认，请在 Gitee 检查对应提交，避免重复操作。
- 附件单件最多 20 MB，单次最多变更 99 件另加索引，实际请求还受 Gitee 接口限制。删除只移除当前版本。导出包括引用的附件，ZIP 在本机内存中生成，文件不加密。大批量操作推荐电脑端。无法解码的特殊图片、PDF 可下载原件查看。

## 验证

npm test 覆盖时间、统计、地址校验、附件上限、版本冲突及异常响应。npm run build 包括静态文件检查。tests/browser.cjs 使用单独安装的 Playwright 和 Edge，在隔离的浏览器会话内模拟项目子路径与 Gitee 请求，无需真实账号。安装了 Playwright 及 Edge 的环境中执行

```sh
node tests/browser.cjs
LARGE=1 node tests/browser.cjs
```

大样本使用模拟字节验证 129 个附件的打包和读取。视口模拟不能代替真实手机的内存、浏览器解码和下载测试。第三方库许可见构建产物 assets/licenses.txt。
