const config = require('./config/runtime');
App({
  globalData: {},
  onLaunch() {
    // 页面共用同一 Promise，并负责显示失败原因与重试入口。
    require('./utils/session').restore().catch(() => {});
  }
});
