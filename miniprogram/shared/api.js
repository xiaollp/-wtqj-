// B 旧签名适配器：真实请求始终归一到 A 的公共入口。
const api = require('../utils/api');
const errors = require('../utils/errors');
const session = require('../utils/session');

function createWriteContext() {
  return {
    idempotency_key: api.createWriteContext().key
  };
}
async function callApi(action, params = {}, options = {}) {
  if (require('../config/runtime').USE_MOCK && action !== 'auth.login' && !session.get()) {
    await session.restore();
    if (!session.get()) {
      const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : [];
      if (pages.length) require('../utils/login-route').requireWelcome(require('../utils/login-route').currentTarget(pages[pages.length-1]));
      throw errors.error('AUTH_REQUIRED');
    }
  }
  if (!require('../config/runtime').USE_MOCK && action !== 'auth.login') await session.ensure({
    retry: true
  });
  const p = {
    ...params
  };
  let context = options.writeContext;
  if (p.idempotency_key) {
    context = {
      key: p.idempotency_key
    };
    delete p.idempotency_key;
  }
  return api.callApi(action, p, context ? {
    writeContext: context
  } : {});
}
async function login() {
  return session.ensure();
}
module.exports = {
  callApi,
  createWriteContext,
  login,
  showError: errors.showError,
  errorMessage: e => (e && e.message) || errors.messages[e && e.code] || '操作失败',
  apiError: (code, request_id = '', retryable = false, message) => errors.error(code, message, {
    request_id,
    retryable
  }),
  updateCurrentUser: session.set,
  requireCloud() {
    if (require('../config/runtime').USE_MOCK) throw errors.error('DEPENDENCY_UNAVAILABLE',
      'Mock 模式禁止访问云存储');
    require('../utils/cloud').initCloud();
    return wx.cloud;
  },
  initCloud: () => require('../utils/cloud').initCloud()
};
