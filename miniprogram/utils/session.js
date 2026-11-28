let user = null,
  task = null,
  lastError = null,
  context = null;
const operations = new Map();
const config = require('../config/runtime');
let mode = config.USE_MOCK;

// 每次进程启动必须由 auth.login 返回有效身份，不从本地存储认定身份。
async function ensure({
  retry = false
} = {}) {
  if (mode !== config.USE_MOCK) {
    user = null; task = null; lastError = null; context = null;
    mode = config.USE_MOCK;
  }
  if (config.USE_MOCK && !require('../mock/api').hasSession()) {
    user = null;
    throw require('./errors').error('AUTH_REQUIRED', '请先进入小程序');
  }
  if (user) return user;
  if (task) return task;
  if (lastError && !retry) throw lastError;
  const api = require('./api');
  context = context || api.createWriteContext();
  lastError = null;
  task = api.callApi('auth.login', {}, {
    writeContext: context
  }).then(result => {
    const current = result && result.user;
    if (!current || typeof current.user_id !== 'string' || !current.user_id ||
      !['NORMAL', 'LIMITED', 'BANNED'].includes(current.account_status)) {
      throw require('./errors').error('INTERNAL_ERROR', '登录返回的用户信息无效');
    }
    user = current;
    context = null;
    return user;
  }).catch(e => {
    lastError = e;
    // 未知结果重试复用原幂等键，不重复发起写操作。
    if (!['TIMEOUT', 'NETWORK_ERROR', 'DEPENDENCY_UNAVAILABLE', 'INTERNAL_ERROR'].includes(e.code) && !e
      .retryable) context = null;
    throw e;
  }).finally(() => {
    task = null;
  });
  return task;
}
module.exports = {
  ensure,
  get: () => mode === config.USE_MOCK ? user : null,
  async startOffline() {
    if (!config.USE_MOCK) throw require('./errors').error('VALIDATION_FAILED', '真实模式不能建立离线会话');
    require('../mock/api').beginSession();
    user = null; lastError = null; context = null;
    return ensure();
  },
  async restore() {
    if (!config.USE_MOCK) return ensure();
    if (!require('../mock/api').hasSession()) return null;
    return ensure({retry: true});
  },
  logout() {
    if (config.USE_MOCK) require('../mock/api').endSession();
    user = null; lastError = null; context = null;
  },
  set(current) {
    mode = config.USE_MOCK;
    user = current;
    lastError = null;
    context = null;
  },
  invalidate() {
    user = null;
  },
  getError: () => lastError,
  canWrite: () => mode === config.USE_MOCK && !!user && user.account_status === 'NORMAL',
  operation(key, factory) {
    if (!operations.has(key)) operations.set(key, factory());
    return operations.get(key);
  }
};
