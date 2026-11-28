# A 部分离线演示与 GitHub 交付说明

2026-11-29。本次没有部署云函数、初始化数据库、推送远程或执行真实跨设备业务。

## 位置与历史

目录：`D:\学校相关\文档存放\计算机\软件工程\问题求解\A部分离线演示版`；分支：`晓-a-demo`；实现提交：`d5f7403`。其后有文档/格式收尾提交，最终提交用 `git log -1 --oneline` 查看。

原集成版保持 `640f6eb`，真实链路优化版最新为 `b42f627`，并非 `1cb57f9`。本轮从最新优化版复制受版本控制的实现，排除私有配置、日志及 UI 比较截图/报告，未覆盖原目录。

本次 fetch 成功。团队历史为 C `b00dc97` → A `af5fd48` → D `2c9e101` → B `d03bd9a`。本地集成历史与其无共同祖先，远程 main `7b238a7` 也是另一条历史。交付分支因此从 `team/member-b` 创建，再纳入本地 A 成果；保留团队祖先，不强推、不覆盖 member-a/main。未来合入 main 的历史策略需团队确认。

## A 实现及团队依赖

| 范围 | 来源与职责 |
| --- | --- |
| 欢迎页、资料页、会话、原生凭证探测、持久头像、新增测试 | 本轮 A；pages/login、utils/session、native-login、login-route、test/offline-demo.test.js |
| A 核心页面、services、utils、统一 Mock | 本地 A 基线 2ee0886、集成 640f6eb、优化 1cb57f9；本轮延续 |
| friend-picker 与核心参考 | 团队 member-a af5fd48 |
| 小组、锐评、统计、通知、纪念、admin、相关 mocks/shared | B d03bd9a；保留功能，仅公共适配与必要文案调整 |
| cloudfunctions/api、database、事务/存储及后端测试 | C/D 经 B 引入；本轮没有改变真实后端规则 |

复制来源文件哈希见 `docs/a-demo-source-baseline.json`，完整交付文件与类别见 `docs/a-delivery-files.json`。不能把团队依赖全部计为 A 新增。

## 启动、登录与数据

开发者工具导入交付根目录，保留 AppID `wx357a9d40d96b809d`，普通编译。默认 `USE_MOCK=true`，无需云端。首次显示欢迎页 → 头像昵称可选 → 点击“进入小程序” → 建立本地会话 → 首页。已进入过会恢复本地会话；退出保留资料和申请。

使用原生 `button open-type="chooseAvatar"` / `bindchooseavatar` 和 `input type="nickname"`，不使用旧 getUserInfo/getUserProfile 授权。昵称允许手填、头像取消可继续，资料都可跳过。头像校验压缩后使用 `FileSystemManager.saveFile` 保存持久路径，真实模式仍走云上传接口。存储不足会报错，可重试或暂不保存资料进入。旧头像文件暂未自动清理，频繁更换可能占用本地配额。

离线首次进入尝试 wx.login，超时上限约 5.5 秒；code 不返回业务、不保存、不打印，不充当身份。失败仍可离线体验。页面明确“离线体验 · 未验证云端身份”。头像昵称是资料，不是凭证。未加入 AppSecret 或新 code2Session 模型。

统一存储键 `a_offline_demo_v2` 保存 users/friends/invitations/cards/apps/files/memo/groups 和 session_active，与旧四账号演示隔离。仅创建一个匿名本地随机 ID，不默认生成假好友或申请。写操作修改状态后查询读取同一份数据；资料更新同步已有申请展示资料。退出仅关闭会话；清除小程序数据才会丢失本地记录。真实模式不能读取此缓存作为认证。

多用户仅由 Node `tests/mock-harness.js` 显式初始化，切换/重置入口受 Node 运行时限制。没有普通账号切换器、测试页面、手填 token 控件。脚本使用独立内存存储，不修改设备数据库。

## 两套验收流程

### 普通用户界面

1. 导入并编译 → 原生选择头像（可取消）→ 微信昵称填充或手填（可跳过）→ 进入首页。
2. 创建普通申请，金额元输入、整数分存储；查看详情和我的申请，返回应刷新。
3. 好友管理 → 创建好友邀请 → 卡片 → 点击原生分享。卡片不含受限正文、金额、截图。
4. 干净安装没有好友，因此不能生成定向审批邀请。此处展示资格提示；不要绕过好友确认规则。可演示好友分享卡片，定向审批完整流程用下一套测试验证。
5. 我的 → 修改资料 → 保存 → 返回检查 → 重新编译/退出再进入，资料与申请应保留。

### 开发测试业务闭环

`npm.cmd run demo:scenario` 在独立 Node 进程初始化测试身份：好友邀请 → 领取 → 发起人确认 → 创建申请 → 定向分享 → 接受前无正文权限 → 接受后审批 → 申请人读取状态、版本 → ALL_APPROVE/ONE_VETO 会审 → 小组邀请、成员快照、待办与审批。还检查撤回、截止/消费有效期、第三人拒绝、重复提交、版本冲突、未知结果原键重试、锐评模板回填。

这是身份上下文模拟，不是真实两个微信账号通信，不给设备添加假好友。B 统计、通知、纪念等独立示例继续标明模拟数据，不声称与统一申请状态全面联动。

## 分享与真实模式边界

保留 open-type=share / onShareAppMessage、非敏感封面、邀请路径和参数，修复旧 `{sharePath}` 条件为 `{{sharePath}}`。没有任意长按调用分享的假交互。验证范围为本地卡片、路径、参数及权限规则；不保证微信服务器转发、接收者认证或跨设备数据同步。另一设备无法读取本设备离线邀请库。

后续将 runtime.js 的 USE_MOCK 设为 false，并填写 C/D 确认的环境 ID。仍使用带幂等键的 auth.login 和云端可信上下文返回 UserSelf，客户端不得声明 user_id/openid；失败不回退 Mock。C/D 需准备 api、集合索引、APP_SECRET、私有文件归属/授权、内容审核。该部署不在本轮执行范围。

## 实际测试与待人工检查

| 验收层级 | 结果 |
| --- | --- |
| 静态、路由、模块、事件、JS/JSON | 通过 |
| 前端 Mock | 17 组通过 |
| Node 测试 | 61 项通过，含新增 8 项离线体验及 9 项真实模式 SDK 桩 |
| 微信原生模板/样式编译 | 39 WXML、42 WXSS 通过 |
| IDE 导入 | 已打开 A-offline-demo；出现 GitLens 连接 GitHub 权限提示，欢迎页当时未正常显示，尚未完成运行验收 |
| 真机头像、昵称、原生分享、wx.login | 未验证，自动测试使用 SDK 桩 |
| 云端认证、业务、跨设备闭环 | 本轮不执行，未通过 |

导入后修正了登录导航直接 require app.json 的兼容风险；人工处理权限提示后须重新编译检查 Console。模板编译通过不等于真机原生 API 成功。

人工重点：头像选择/取消、昵称填充与修改、登录页面视觉、进入首页、头像保存重启、退出保留数据、申请创建及跨页一致、原生分享面板、邀请冷启动参数。IDE 与真机结果应分别记录。

```powershell
npm.cmd test
npm.cmd run test:offline
npm.cmd run test:login
npm.cmd run demo:scenario
python tests/compile-wechat.py "D:\Program Files\微信web开发者工具\resources\app.asar.unpacked\node_modules\wcc-exec"
```

## GitHub 上传

本轮只本地 commit，不 push。交付包括 A 前端、已注明来源的 B/C/D 依赖、测试、工程配置与说明，不包括私有 IDE 配置、密钥、日志、缓存、备份或 UI 比较副本。AppID 是项目标识，不是密钥。

用户审阅后在交付目录执行：

```powershell
git status --short
git log -3 --oneline
git remote -v
git push -u team HEAD:refs/heads/晓-a-demo
```

如果同名远程分支已被创建且历史冲突，应停止核对，不加 --force。main 与业务历史原本不相连，后续 PR 目标基线需团队确定。

API 依据：[微信官方头像昵称说明](https://github.com/wechat-miniprogram/mp-user-avatar/blob/master/README.md)、[wx.login 文档入口](https://developers.weixin.qq.com/miniprogram/dev/api/open-api/login/wx.login.html)、[持久文件文档入口](https://developers.weixin.qq.com/miniprogram/dev/api/file/FileSystemManager.saveFile.html)。微信文档站本次无法直接抓取；未因此宣称实际验证通过。

人工权限步骤依据：[computer-use 技能](C:/Users/思晓/.codex/plugins/cache/openai-bundled/computer-use/26.1120.50957/skills/computer-use/SKILL.md) 引用 guidance：“Do not act on security or privacy permission requests”。因此没有代点 GitLens 权限提示。
