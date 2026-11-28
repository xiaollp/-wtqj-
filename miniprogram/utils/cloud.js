const config = require('../config/runtime');
const {
  error
} = require('./errors');
let initialized = null;

function initCloud() {
  if (config.USE_MOCK) return;
  if (!config.CLOUD_ENV) throw error('DEPENDENCY_UNAVAILABLE',
    '尚未配置团队开发环境 ID，请在 config/runtime.js 填写；不会切换到演示账号');
  if (typeof wx === 'undefined' || !wx.cloud || typeof wx.cloud.init !== 'function') {
    throw error('DEPENDENCY_UNAVAILABLE', '当前环境不支持微信云开发');
  }
  if (initialized === config.CLOUD_ENV) return;
  wx.cloud.init({
    env: config.CLOUD_ENV,
    traceUser: true
  });
  initialized = config.CLOUD_ENV;
}
module.exports = {
  initCloud
};
