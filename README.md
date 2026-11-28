# 消费审批 · A 部分离线演示

开发者工具导入本目录，普通编译。默认 USE_MOCK=true，无需部署云函数。欢迎页可使用原生头像选择和昵称填写，也可跳过进入。离线体验未验证微信身份，数据只保存在本设备。

完整说明：[A部分离线演示与GitHub交付说明.md](A部分离线演示与GitHub交付说明.md)。

```powershell
npm.cmd test
npm.cmd run test:offline
npm.cmd run demo:scenario
```

demo:scenario 是独立 Node 多用户业务规则测试，不操作设备数据。普通 UI 无测试账号切换器。没有好友时不能生成定向审批邀请；可先展示好友分享卡片，完整流程由测试验证。

真实模式保留 auth.login 可信云身份接口，不自动回退 Mock。本轮未部署云端、未推送远程，IDE 与真机人工验收状态见完整说明。
