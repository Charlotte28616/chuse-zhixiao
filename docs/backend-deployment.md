# 初色智校后端部署交接

以下示例适用于 Linux ECS 上的单个 Node.js 服务实例。存储使用 JSON 文件。容器部署时，将持久卷挂到同一个数据目录，并保持单实例写入。

## 启动和迁移

在项目根目录执行以下命令。请先让运行服务的账户对持久化磁盘上的目录拥有读写权限。

```bash
export CHUSE_DATA_DIR=/var/lib/chuse-zhixiao
export PORT=8088
node server/server.js
```

默认数据文件是项目下的 `data/db.json`。配置生效后，服务使用 `CHUSE_DATA_DIR/db.json`。迁移时先停止旧服务，再把旧库复制到新目录，核对文件和权限后再启动。空目录会初始化一个新库。备份和恢复时应停止服务，并保存独立的数据库副本。

## 验收

1. 在服务器上请求 `http://127.0.0.1:8088/api/health`，确认返回 `ok: true`。
2. 使用测试登录会话创建测试班级，用 `POST /api/registrations` 给虚构学生报名，记录返回的 `studentId`。
3. 用 `GET /api/classes/{classCode}/roster` 查询名册，确认出现同一个 `studentId`。
4. 用 `POST /api/attendances` 登记首次出勤，确认同一个 `studentId` 对应 `deductLessons: 1`。
5. 重启服务，重新登录，再查名册和 `GET /api/attendances`，核对学生 ID、考勤记录 ID 和扣课数。

## 当前交付范围

该版本用于隔离演示。当前登录为演示实现，部署时仅供受控测试环境访问。接入真实学生数据前需要补齐正式认证和权限验证。家长绑定、重复扣课和线上页面联调仍待处理。

## AI 视频和图片上传

上传默认关闭。只在受控测试环境启用，使用私有测试桶和仅允许写入 `ai-media/` 的凭据。把华为 OBS Node.js SDK 安装到项目中（`npm install esdk-obs-nodejs`），在服务进程中配置 `CHUSE_OBS_ENABLED=1`、`OBS_ENDPOINT`（桶所在区域的 HTTPS Endpoint）、`OBS_BUCKET`、`OBS_ACCESS_KEY_ID`、`OBS_SECRET_ACCESS_KEY`，临时凭据另配 `OBS_SECURITY_TOKEN`。浏览器直传时，在桶的 CORS 配置允许测试页面的来源、PUT 方法和 Content-Type 请求头。

用有报表权限的测试会话发 `POST /api/ai/uploads`，请求体示例为 `{"contentType":"video/webm"}`。支持 JPEG、PNG、MP4、WebM。成功后，使用返回的 `uploadUrl`、`method` 和 `headers`，将文件二进制作为请求体上传。OBS 返回 2xx 才表示文件上传成功。保留 `objectKey` 供后续推理使用。签名有效期为 300 秒，签名 URL 应留在当前上传流程。

当前接口签发上传凭证，浏览器页面接线、真实 OBS 上传和 ModelArts 推理服务仍需联调。
