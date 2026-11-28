# A 部分开发与联调说明

本轮在原微信云开发 QuickStart 上新增 A 的业务前端，默认本地 Mock。代码已完成 Node 自动测试和微信独立 WXML/WXSS 编译检查；尚未通过 IDE 模拟器、真机和真实云接口验收，不能视为云端业务已部署。

## 原始结构与改动

项目根目录是 `代码`，`project.config.json` 指向 `miniprogram/` 和 `cloudfunctions/`。原来只有 `pages/index/index`、`pages/example/index` 两个示例页面，无业务服务和依赖。本轮保留这两个页面、原组件、图片、`envList.js`、`quickstartFunctions`、上传脚本和私有项目配置；新建业务页面和公共层，修改 app 启动、页面注册、全局样式、默认编译入口及项目名称。原 AppID 保留。

关键目录：

- `miniprogram/config/runtime.js`：Mock 开关、云环境、私有上传目录、GROUP 规则。
- `miniprogram/utils/`：api、errors、validation、operation、files、page、session、routes；`index.js` 为 B 的统一入口。
- `miniprogram/services/`：6 个模块的 action 封装。
- `miniprogram/mock/api.js`：本地持久化 Mock，四个独立身份、权限、版本和幂等结果。
- `miniprogram/pages/`：15 个新增页面目录（含两个 B 占位页）。
- `tests/run.js`、`package.json`：零第三方依赖的自动测试。

## 已实现功能

微信云身份登录封装、昵称/头像修改和账号状态；好友邀请创建/领取/确认/拒绝、好友与收发邀请分页；NORMAL/JOINT/GROUP 创建、整数分金额、描述/标签/时效/图片校验；我的申请筛选分页、受权限保护的详情；普通申请指定好友分享、邀请接受、邀请记录；同意/拒绝、多行理由和模板回填入口；审批历史、NORMAL 开启会审、名单/规则/进度、撤回、已通过申请消费有效期。整体审批结果只显示接口返回值。

## 页面路由

以下路径均已在 app.json 注册。B 跳回 A 使用固定参数 `application_id`，不要传操作人 user_id。

| 路由 | 用途及参数 |
|---|---|
| `/pages/home/index` | 首页 |
| `/pages/profile/index` | 登录及个人资料 |
| `/pages/friends/index` | 好友及邀请管理 |
| `/pages/friend-accept/index` | 领取好友邀请，token |
| `/pages/create/index` | 新建申请 |
| `/pages/list/index` | 我的申请 |
| `/pages/detail/index` | 申请详情，application_id |
| `/pages/share/index` | 定向分享，application_id |
| `/pages/accept/index` | 接收审批邀请，card_id |
| `/pages/approval/index` | 提交审批，application_id |
| `/pages/history/index` | 审批历史 |
| `/pages/review/index` | 会审设置与进度，application_id |
| `/pages/inbox/index` | 审批邀请和有权限申请入口 |
| `/pages/groups/index` | 小组占位 |
| `/pages/ranking/index` | 锐评榜占位 |

## 公共工具与调用

统一 CommonJS 入口：`miniprogram/utils/index.js`。从 `pages/某页/index.js` 使用：

```javascript
const { callApi, createWriteContext, uploadImage, previewFiles, showError } = require('../../utils');
const ctx = createWriteContext(); // {key:string}，随机且不超过 64 字符
const params = { application_id: 'app_001', decision: 'REJECT',
  comment: '已有同类设备，建议暂缓购买', expected_version: 3 };
try {
  const result = await callApi('approvals.submit', params, { writeContext: ctx });
  // result 是业务 data；结果使用 result.application_status，随后重新查询详情。
} catch (error) {
  // 超时：保存原 params 和 ctx，用户主动重试。禁止自动重新生成键。
  // STATE_CONFLICT：重新查询详情，让用户再次确认，以新 version 和新键提交。
  showError(error);
}
```

- `callApi(action, params = {}, options = {}) -> Promise<data>`：真实模式固定调用 `api`，data 为 `{action,params}`。失败抛带 code/message/request_id/retryable/data 的 Error；不弹窗、不自动重试。A 写接口强制 writeContext，未知的 B/D 写 action 也必须显式提供 writeContext；B/D 新查询不要传幂等键。
- `createWriteContext() -> {key}`：放在一个逻辑写操作的生命周期内保存，不能每次重试重新创建。
- `uploadImage(filePath) -> Promise<{file_id}>`：验原图 ≤10MB，循环压缩并验证实际宽高和大小，长边 ≤1280、≤200KB 才上传。压缩不达标时明确失败；失败图片必须移除/重新选择才能创建申请。
- `previewFiles(file_ids, currentFileId?) -> Promise<void>`：每次通过 support.getFileUrls 重新取授权地址，检查有效期后 wx.previewImage；不缓存公开 URL。
- `showError(error) -> void`：由页面显式调用，通用中文提示及 request_id，不显示堆栈。
- `utils/operation.js`：保留参数快照和幂等键、阻止并发及未知结果时改参。按账号/页面/参数保存本地待确认操作，成功后清空。重进对应页面并登录原账号可重试原请求；非 retryable 故障须先核对现状。若本地存储失败，内存仍保留，勿关闭小程序。

路由统一入口：

```javascript
const routes = require('../../utils/routes');
routes.go('detail', { application_id: 'app_001' });
routes.go('approval', { application_id: 'app_001' });
routes.go('groupSelect', { application_id: 'app_001' });
```

`external.groupSelect/templateSelect/statistics/notifications/summary/memorial` 当前为 null，得到真实路径后再填写并注册页面。模板选择约定（待 B 确认）：模板页 `getOpenerEventChannel().emit('templateSelected', {text:'模板正文'})`，再返回；只填入拒绝编辑框，最终提交仍由服务端审核。不得假定模板预审等于最终正文审核。

## Services 映射

所有封装签名均为 `(params = {}, options = {}) -> Promise<data>`，模块内函数名与 action 后缀一致。

| 文件 | 导出函数 → action |
|---|---|
| `services/auth.js` | `login` → `auth.login`；`profile` → `auth.profile` |
| `services/friends.js` | `createInvitation` → `friends.createInvitation`；`claimInvitation` → `friends.claimInvitation`；`confirmInvitation` → `friends.confirmInvitation`；`list` → `friends.list`；`invitations` → `friends.invitations` |
| `services/applications.js` | `create` → `applications.create`；`list` → `applications.list`；`get` → `applications.get`；`share` → `applications.share`；`getInvitation` → `applications.getInvitation`；`acceptInvitation` → `applications.acceptInvitation`；`invitations` → `applications.invitations`；`withdraw` → `applications.withdraw`；`setValidity` → `applications.setValidity` |
| `services/approvals.js` | `submit` → `approvals.submit`；`progress` → `approvals.progress`；`history` → `approvals.history` |
| `services/reviews.js` | `start` → `reviews.start`；`progress` → `reviews.progress` |
| `services/support.js` | `getFileUrls` → `support.getFileUrls` |

## 启动与演示

1. 微信开发者工具“导入项目”，选择 `D:\学校相关\文档存放\计算机\软件工程\问题求解\代码`（不是单独 miniprogram 目录）。确认 AppID 为你有开发权限的应用；原项目为 `wx357a9d40d96b809d`，未替换。
2. 选择稳定基础库 ≥3.6.5，启用 ES6 转换/增强编译。本机私有配置已有 3.18.0，会覆盖项目默认 3.6.5。无需构建 npm；Mock 不需要部署云函数。
3. 编译默认首页 → “我的”登录小安 → 好友管理创建邀请并复制路径 → 切换小白 → 首页好友管理 → 接收页粘贴路径领取 → 切回小安，确认候选人。
4. 小安新建 NORMAL 申请 → 详情定向分享给小白 → 小白首页“待我审批”接受邀请 → 详情提交同意/拒绝 → 小安“我的申请”查看结果。
5. 与小陈重复好友流程，创建 JOINT 选择小白、小陈。Mock 中从详情复制申请 ID，切换审批人后从待办页 ID 输入框打开。真实会审通知入口待 D；没有擅自新增待办 API。无权用户即使有 ID 也不能看正文。
6. Mock 数据键为 `a_mock_v1`，关闭后仍保留。测试图片地址为设备临时文件，重启或换设备可能失效，需重新选图。Mock 不跨设备同步；微信转发及双真机联调需真实后端。
7. 本地执行 `cd 代码`、`npm test`。不需要 npm install。

## 切换真实云环境

在 `config/runtime.js` 将 USE_MOCK 改为 false，填 C 提供的 CLOUD_ENV。D 确认私有存储权限、上传路径与归属校验方案后再填 PRIVATE_UPLOAD_PREFIX；该字段为空时上传明确拒绝，不假设普通目录天然私有。确认真实 api 已部署及当前 AppID 关联环境。所有业务接口随总开关一起切换，页面没有直连数据库。

GROUP 当前遵循 2026-11-18 C 通知：先 create(mode=GROUP)，再由 B groups.submitApplication 绑定小组。2026-11-14 设计文档的 NORMAL→GROUP 有冲突；最终规则待 C/B 确认。若改为旧规则，调整 GROUP_CREATE_MODE；A 不自行实现 B 的提交业务。

## 实际验证结果

2026-11-23 执行 `node tests/run.js`，17 组测试通过：语法/JSON/导入/页面注册/事件、金额与表单边界、幂等和查询约束、好友三步确认、创建重放、邀请访问控制和拒绝流程、两种会审聚合、版本冲突与本人禁审/撤回、同意与消费到期、分页、图片权限、真实传输形状（stub）和超时、未知请求/重复点击、页面冲突刷新、图片失败拦截、LIMITED/BANNED 与写失败回滚、跨页面重建恢复原请求。

调用本机微信开发者工具自带 `wcc.exe` 和 `wcsc.exe`，18 个 WXML 和 19 个 WXSS（包括保留模板和组件）编译成功。首次发现的条件表达式转义问题已修复后重编译通过。

实际尝试 CLI 打开项目失败：工具用户配置目录下缺少 `.cli`，报 ENOENT；没有更改 IDE 用户配置或声称模拟器通过。仍需手动启动 IDE 完成视觉、路由栈、分享卡片、微信图片压缩/上传/预览、双设备和真机测试。Node 图片与云调用为 stub，不能证明真实云服务可用。独立模板/样式编译通过不等于完整 IDE 项目运行验收。

## B / C / D 待联调清单

- B：小组页面/提交路径、模板选择路径与 eventChannel 回填约定；小组/锐评榜当前为明确占位。小组相关服务不在本轮实现。
- C：所有上述 22 个 action 尚未连接真实云端；提供环境 ID，核对错误 envelope、权限、版本、分享路径与 A 路由，以及 GROUP 最终规则。
- D：私有目录和文件归属映射、临时文件清理、support.getFileUrls、头像校验；正式正文安全审核/隐藏策略、会审通知、统计/总结/纪念页面。Mock 不执行真实内容审核，也没有伪造云审核通过。
- 配置：确认 AppID 的开发权限、云环境 ID、api 部署、私有存储规则和图片域名。真实模式不要依赖私有配置里关闭 URL 检查的调试选项。

参考能力说明：[腾讯官方图片 API 文档](https://intl.cloud.tencent.com/jp/document/product/1219/57745)。真实设备的压缩效果仍以实际尺寸与文件大小校验为准。
