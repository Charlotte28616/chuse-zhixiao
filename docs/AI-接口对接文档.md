# AI 智慧教学系统 · 前端接口对接文档

> 适用：华为 ICT 大赛创新赛赛题一 · 初色智校 AI 增量功能
> 前端统一封装入口：`ai-api.js`（`window.AiApi`），演示数据：`ai-data.js`（`window.AI_DATA`）

## 一、统一约定

- 前缀 `/api`；鉴权 `Authorization: Bearer`（复用现有登录体系）。
- 返回：`{ ok:true, data }` 或 `{ ok:false, message }`；列表：`{ list, total }`。
- 写操作先全量校验再落库；所有 AI 结果由后端算法产出，**前端不编造精度/评分/实验结果**。
- **安全**：华为云 API Key、模型密钥一律放服务端，前端代码不出现任何 Key。

## 二、演示 / 真实切换

`ai-api.js` 默认返回演示数据（`{ ok:true, demo:true, data }`），页面均标注「演示数据」。接入真实后端时：

```js
AiApi.setBase('/api');   // 后端地址（同源可留空）
AiApi.useReal(true);     // 切换真实请求，其余调用代码无需改动
```

## 三、接口清单

| 模块 | 方法 | 路径 | 说明 | 对应页面 |
|---|---|---|---|---|
| 标准动作 | GET | `/api/ai/actions` | 标准动作列表（支持 keyword） | ai-action-library |
| 标准动作 | POST/PUT | `/api/ai/actions[/:id]` | 新建 / 编辑（含权重、关节角度） | ai-action-library |
| 标准动作 | DELETE | `/api/ai/actions/:id` | 删除 | ai-action-library |
| 上传 | POST | `/api/ai/upload` | 视频 / 图片上传（multipart，返回 OBS 地址） | ai-classroom |
| 姿态识别 | POST | `/api/ai/pose` | 人体关键点识别（MediaPipe，返回归一化坐标 + 置信度） | ai-classroom |
| 分析任务 | POST | `/api/ai/analysis` | 提交分析任务，返回 taskId / status | ai-classroom |
| 分析任务 | GET | `/api/ai/analysis/:id` | 查询任务结果（评分、覆盖率、雷达） | ai-analysis |
| 骨骼数据 | GET | `/api/ai/analysis/:id/skeleton?who=teacher|student` | 骨骼关键点序列 | ai-analysis |
| DTW/评分 | GET | `/api/ai/analysis/:id/score` | DTW 匹配路径 + 多维评分 | ai-analysis |
| 错误定位 | GET | `/api/ai/analysis/:id/errors` | 错误动作列表（时间/关节/角度/建议） | ai-analysis |
| 报告生成 | POST | `/api/ai/reports/generate` | 盘古大模型生成学习报告 | ai-report |
| 报告 | GET/PUT | `/api/ai/reports/:id` | 查询 / 编辑保存 | ai-report |
| 报告发布 | POST | `/api/ai/reports/:id/publish` | 教师审核后发布给家长 | ai-report |
| 成长档案 | GET | `/api/ai/growth/:studentId` | 累计时长/考勤率/评分/雷达/报告 | parent-ai |
| 考勤/课堂 | GET | `/api/students/:id/attendances`、`/api/attendance-rate` | 复用现有接口 | ai-assistant |
| 语音识别 | POST | `/api/ai/asr` | 华为云 SIS 语音转文字（音频流） | ai-assistant |
| 语音合成 | POST | `/api/ai/tts` | 华为云 SIS 文字转语音 | ai-assistant |
| AI 问答 | POST | `/api/ai/qa` | MaaS 大模型 + 真实数据取数 | ai-assistant |
| 设备 | GET | `/api/ai/devices` | 设备台账与连接状态 | ai-devices |
| 设备 | POST | `/api/ai/devices/:id/bind|unbind|test` | 绑定 / 解绑 / 测试 | ai-devices |
| 健康 | GET | `/api/ai/health` | `{"status":"up"}` | 部署探针 |

## 四、关键字段

- 标准动作：`{ id,name,dance,difficulty,desc,cover,video,weights{arm,leg,torso,foot},scoreWeights{posture,rhythm,flow,completion},jointAngles[{joint,standard,tolerance}],keys }`
- 分析结果：`{ id,student,className,action,recordedAt,duration,scores{overall,posture,rhythm,flow,completion},coverage,jointDeviations[],radar{},errors[],confidence[],weightDist[],dtw{n,m,path},experiments[] }`
- 学习报告：`{ id,student,className,action,date,overall,abilities{},strengths,problems,advice,homework,history[],status,reviewed }`

## 五、华为云建议选型

| 能力 | 华为云服务 |
|---|---|
| 人体姿态识别 / 算法推理 | ModelArts |
| 视频与图片存储 | OBS |
| 大模型学习报告 / 教务问答 | MaaS（盘古大模型） |
| 语音识别 / 合成 | SIS |
| 部署 | ECS + systemd |

## 六、错误码约定

- `401` 未登录；`403` 无权限；`422` 参数校验失败；`501` AI 后端未接入（当前 server 桩返回）；`500` 服务异常。