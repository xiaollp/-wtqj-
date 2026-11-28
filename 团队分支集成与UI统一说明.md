# 团队分支集成与 UI 统一说明

2026-11-28 完成安全的本地集成。默认 Mock；没有推送、创建 PR、修改远程 main，也没有执行真实数据库初始化、迁移或删除。独立编译和自动测试通过，微信 IDE 视觉验收与真机仍待完成。

## 版本与保护

本地原先无 Git。修改前复制全部 137 个文件至工作区 `integration-backups/local-a-20261128/代码`，随后初始化 Git，建立基线提交 `2ee0886410800a461265a004add3ccaf4cfcfe3a`，切换到 `integration/team-ui-20261128` 开发。原始文件（含私有项目配置和当时未跟踪文件）均在备份内。

远程为 https://github.com/xiaollp/-wtqj- ，本地 remote 名 `team`。`git ls-remote --heads` 成功；普通 fetch、HTTP/1.1 浅 fetch 和单分支 fetch 均因连接重置/超时失败。为继续工作，改从 GitHub codeload 获取源码 ZIP，读取 ZIP comment 核对精确提交 SHA。没有把快照获取写成完整 Git 历史获取成功。

|分支|已核实提交|用途|
|---|---|---|
|main|7b238a7b3c40ab27a212500ddd541559043c8809|仅核对远程引用，不导入 README 覆盖本地|
|member-a|af5fd48000b0db3d9cde91b97865bdb75724d40b|已获取、逐文件审查|
|member-b|d03bd9a3f9fef934a77911f52a3fa6986391cc61|已获取、逐文件审查|
|马华敏_C|b00dc9799f3e5cf2017b1e39752128d777e8b9bd|已获取、逐文件审查|
|member-d|2c9e1018ad35a3a0fcd73f42ed6409f028680d35|已获取、逐文件审查|

快照、下载归档及工作脚本在 `integration-backups/`，不纳入项目 Git。文件级比较见 `docs/integration/分支文件差异清单.md` 与 `branch-file-hashes.json`。B-DELIVERY 声明以 D 2c9e101 为基础，字节比对确认 B 的 cloudfunctions/api 与 D 全部一致；C 与该版本有 9 个同名后端文件差异。没有用 C 的旧文件覆盖 D 的后续实现。完整 Git ancestry 因 fetch 失败尚未验证。

## 取舍与功能

|范围|集成决定|
|---|---|
|本地 A app.js、业务页面、utils、AppID|保留为主体；手工修改注册、路由和样式|
|member-a|参考 A-HANDOFF；引入分页 friend-picker，应用于创建、分享和会审；补 approvals.todos 前端及 Mock；已有后端待办直接复用|
|member-b|引入 groups/comments/statistics/notifications/artifacts 页面、相关 services、显示/分页/小票辅助工具和原 Mock；不引入另一套首页、资料页和申请页面|
|C/D|采用 B 内含且与 D 相同的完整 api、database、scripts、后端测试；保留事务、Repository、幂等、文件核验、Outbox 实现，不调整核心规则|
|管理员|保留 admin 独立前端、会话及权限保护，不提供普通小程序切换管理员入口|
|同名 groups/index|旧文件仅为明确占位，经审查后采用 B 真实页面|
|同名 shared/api 与写工具|建立兼容层，真实请求最终均走本地 utils/api；修复 B 未知结果时可改参换键的问题|
|project.config.json/private|保留本地有效 AppID、基础库及设置；未覆盖团队配置|
|package.json|融合为零依赖测试命令；保留独立 admin 启动命令|

## 当前 GROUP 契约

实查 C/D 的 `modules/applications/index.js`：create 仅接受 NORMAL/JOINT。`modules/groups/index.js`：仅允许无邀请、无参与人的 NORMAL 提交小组后转 GROUP。B 提交页与此一致。旧 11 月 18 日通知描述的直接 create(GROUP) 与代码冲突，本次按当前代码接入；没有偷偷修改后端。

`config/runtime.js` 的 GROUP_CREATE_MODE 已集中设为 NORMAL。创建页选择 GROUP 表示“小组审批流程”：先创建 NORMAL，随后进入新增的 groups/select 选组，再调用 B submit。详情也可将符合条件的普通申请送入小组。代码规则今后若变更，需同步该配置与 B 资格判断，而非仅修改标签。

## 统一公共 API

标准入口 `miniprogram/utils/index.js`：

```javascript
const {callApi, createWriteContext, uploadImage, previewFiles, showError} = require('../../utils');
const context = createWriteContext(); // {key}
await callApi('groups.create', {name:'学习小组'}, {writeContext:context});
const image = await uploadImage(filePath); // {file_id}
await previewFiles([image.file_id]);
```

callApi 成功返回 data，失败抛 code/message/request_id/retryable/data。不自动重试，不真实失败回退 Mock。读操作不带幂等键，写操作必须有键。原参数和键由 Operation 保存，版本冲突必须刷新并由用户重新确认。

兼容入口 `shared/api.js` 保留 B 的 createWriteContext()→{idempotency_key}；旧的 params 内键被集中取出，转换为 utils 的 writeContext。`shared/images.js` 为旧调用方提供 uploadImage→file_id 字符串；新页面统一使用 utils 的对象返回。B services 的旧读函数名通过 applications/friends 的别名兼容。组件事件也有真实测试覆盖。

A 的审批页以 `mode=pick` 打开 B templates，接收 `templateSelected({template_id,content})`，只回填编辑框，正式拒绝仍走 approvals.submit。收藏来源计数尚未与后端对齐，不额外发送未知字段。

## 路由清单

以下为当前 app.json 的真实注册值。三个旧分享路径为纯重定向桥接，不包含重复业务页。

- `/pages/home/index`
- `/pages/groups/index`
- `/pages/profile/index`
- `/pages/friends/index`
- `/pages/friend-accept/index`
- `/pages/create/index`
- `/pages/list/index`
- `/pages/detail/index`
- `/pages/share/index`
- `/pages/accept/index`
- `/pages/approval/index`
- `/pages/history/index`
- `/pages/review/index`
- `/pages/inbox/index`
- `/pages/index/index`
- `/pages/example/index`
- `/pages/groups/create`
- `/pages/groups/detail`
- `/pages/groups/invite`
- `/pages/groups/invitations`
- `/pages/groups/invitation`
- `/pages/groups/todos`
- `/pages/groups/submit`
- `/pages/comments/templates`
- `/pages/comments/template-edit`
- `/pages/comments/ranking`
- `/pages/comments/report`
- `/pages/statistics/index`
- `/pages/notifications/index`
- `/pages/artifacts/index`
- `/pages/artifacts/detail`
- `/pages/groups/select`
- `/pages/friends/accept`
- `/pages/applications/invitation`
- `/pages/applications/detail`

A 详情固定 `application_id`；groups/select 接 application_id，选组后 groups/submit 同时接 group_id/application_id。B 待办直接跳 A detail/index。friends/accept、applications/invitation、applications/detail 桥接 C 返回的旧分享地址。

导航保持首页、小组、锐评榜、我的。个人中心可进入好友、审批历史、模板、统计、通知、纪念。首页保留 A 功能；B 统计/纪念仍使用示例时有明确说明。

## UI 修改

基于 B 最终主题采用微信绿 #07a854、浅灰 #f6f6f6、白色分组和黑灰文字。A 全局复用颜色变量、16rpx 卡片圆角、28rpx 内容间距、统一按钮/禁用态、输入框、提示、状态标签及安全区底边距；去除 A 深色大横幅和重阴影。好友选择改用带分页与人数提示的共用组件。保留 B 纪念小票的 Canvas 排版和特色效果。

设计变量在 app.wxss，B 共用规则在 shared/b-theme.wxss。未改动 B 的原有局部布局数据处理。当前只验证了模板/样式编译，不能声称已逐机型目视检查无溢出。

## Mock 与演示

统一总开关为 config/runtime.js 的 USE_MOCK，config.js 的 B 模块开关均映射到它。A 原四用户和本地数据键 a_mock_v1 保留；小组状态也存入同一数据源。B 原 groups Mock 文件保留作参考，但活动服务不再使用那套独立用户/申请。

演示：

1. “我的”登录小安；通过原好友创建/领取/确认流程与小白建立关系。
2. 小安进入底部“小组”创建小组、邀请小白；切换小白，在小组邀请记录中接受。
3. 切回小安，新建申请选 GROUP，进入选组并确认提交。
4. 切换小白，在小组待办或首页“待我审批”打开同一申请，进入 A 详情同意/拒绝。
5. 小安查看最终状态，小白小组待办移除已完成事项。JOINT 同样出现在 A 的统一待办中。
6. 审批选择拒绝 → 选择模板 → 文本回填 → 用户确认提交。新建/编辑模板、收藏、举报等原 B 演示能力保留。

统计、授权好友 PK、通知和纪念仍沿用 B 独立示例，不读取 A 新申请。纪念入口展示三条示例，并保留生成小票/保存图片功能；不把 A 的真实 ID 传入只能识别示例 ID 的 Mock。真实模式仍走 D 的待接扩展接口，不会回退示例。A 原 Mock 上传文件为设备临时路径，跨设备不能共享。

## 测试记录

- 修改前：原 A 17 组全部通过。
- 修改后 `npm test`：原 A 17 组 + node:test 44 项全部通过。其中 37 项是原 C/D 业务、事务、索引/Repository/Outbox 测试，7 项是新增跨 A/B 集成测试。
- 新测试覆盖：共享小组完整闭环、无权查看邀请、已分享申请禁止转组、版本冲突、模板回填、静态路由和导航、旧幂等签名真实传输形状、真实失败不回退、B 未知结果保护、统一 Mock 开关。
- B 原快照 `test/miniprogram.test.js` 原样运行 5/5 通过。直接在集成目录运行旧测试初次 1/5 通过，因为它依赖被替换的另一套 A 页面、prepareImage 内部接口及旧初始化方式；原文件保留于 docs/integration/原分支前端测试.js，活动测试已改为统一架构的 7 项，未把旧失败隐藏成通过。
- 微信工具自带 wcc：38 个 WXML 编译通过；wcsc：41 个 WXSS 编译通过（包括组件、模板与路径桥接）。所有注册页面文件、JS/JSON、静态 require、WXML 事件均通过检查。
- Windows computer-use 尝试启动 IDE，返回 app approval timed out，未完成模拟器截图/手动交互验收。真机分享、图片压缩、订阅授权、Canvas 小票保存、多尺寸布局与真实云端均未测试。

## 剩余联调事项

1. C/B 确认 GROUP 以当前实现为准并同步旧通知。
2. D 的 modules/extensions.js 当前仍为空。comments/statistics/notifications/artifacts 实际云业务没有注册；不把其前端和 Mock 宣称为后端已实现。
3. 云环境 ID、私有目录、文件归属校验及审核服务需配置；本轮没有部署或执行数据库脚本。B 小票真实上传路径仍是其交付的 uploads/<user_id>/，D 必须确认存储权限与回传校验。
4. admin/config.js 默认 mock:true、contractConfirmed:false；真实管理员协议、Cookie/CSRF/权限值待 D 确认。
5. 统计/纪念尚未与 A 本地结果联动；模板收藏来源、举报/拉黑范围维持 B 现状，未擅自扩展后端字段。
6. 完整 Git 远程历史尚未 fetch 成功，只使用核对 SHA 的源码快照；后续网络稳定时再获取历史。

## 打开工程与检查

微信开发者工具导入当前“代码”目录，保留现有 AppID，基础库使用本机已配置的稳定版本，编译默认 pages/home/index。Mock 无需 npm install、云环境或云函数部署。个人中心切换本地演示账号。执行 npm test 做回归；`python tests/compile-wechat.py "<工具安装目录>/resources/app.asar.unpacked/node_modules/wcc-exec"` 做独立编译。

管理员单独 `npm run admin`，浏览器打开其输出的本地地址；演示账号按 docs/B-DELIVERY.md，不接入小程序普通用户入口。

需要手工重点验证：四个底部导航、申请表单好友选择器、审批模板回填、小组邀请与提交、统计筛选、通知设置、纪念小票生成/保存、独立管理员登录及权限边界。云端联调另行完成。
