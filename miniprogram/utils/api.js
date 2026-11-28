const config = require('../config/runtime');
const {
  error,
  messages
} = require('./errors');
const writes = new Set(['auth.login', 'auth.profile', 'friends.createInvitation', 'friends.claimInvitation',
  'friends.confirmInvitation', 'applications.create', 'applications.share',
  'applications.acceptInvitation', 'applications.withdraw', 'applications.setValidity',
  'approvals.submit', 'reviews.start', 'groups.create', 'groups.invite', 'groups.acceptInvitation',
  'groups.submitApplication', 'comments.saveTemplate', 'comments.deleteTemplate', 'comments.favorite',
  'comments.unfavorite', 'comments.report', 'comments.block', 'comments.unblock',
  'notifications.preferences.update', 'artifacts.generateCard', 'artifacts.completeCard'
]);
const reads = new Set(['friends.list', 'friends.invitations', 'applications.list', 'applications.get',
  'applications.getInvitation', 'applications.invitations', 'support.getFileUrls', 'approvals.progress',
  'approvals.history', 'reviews.progress', 'approvals.todos', 'groups.list', 'groups.get',
  'groups.invitations', 'groups.getInvitation', 'groups.todos', 'comments.templates', 'comments.ranking',
  'comments.favorites', 'statistics.dashboard', 'statistics.tags', 'statistics.pk',
  'notifications.preferences.get', 'artifacts.get'
]);

function createWriteContext() {
  return {
    key: Date.now().toString(36) + '-' + Array.from({
      length: 4
    }, () => Math.random().toString(36).slice(2, 12)).join('')
  };
}
async function callApi(action, params = {}, options = {}) {
  if (options.idempotency_key) options = {
    writeContext: {
      key: options.idempotency_key
    }
  };
  const p = Object.assign({}, params);
  const write = writes.has(action) || (!reads.has(action) && !!options.writeContext);
  if ('user_id' in p || 'openid' in p) throw error('VALIDATION_FAILED', '不允许客户端声明 user_id 或 openid');
  if (write) {
    const key = options.writeContext && options.writeContext.key;
    if (typeof key !== 'string' || !key.length || key.length > 64) throw error('VALIDATION_FAILED',
      '写操作必须提供 writeContext');
    if (p.idempotency_key && p.idempotency_key !== key) throw error('IDEMPOTENCY_CONFLICT');
    p.idempotency_key = key;
  } else if (p.idempotency_key || options.writeContext) throw error('VALIDATION_FAILED', '查询不得携带幂等键');
  if (p.limit !== undefined && (!Number.isInteger(p.limit) || p.limit < 1 || p.limit > 50)) throw error(
    'VALIDATION_FAILED', '分页数量应为 1～50');
  let r;
  try {
    if (config.USE_MOCK) r = await require('../mock/api').dispatch(action, p);
    else {
      require('./cloud').initCloud();
      if (action !== 'auth.login') await require('./session').ensure();
      r = (await wx.cloud.callFunction({
        name: 'api',
        data: {
          action,
          params: p
        }
      })).result;
    }
  } catch (e) {
    if (e.code && messages[e.code]) throw e;
    throw error(/timeout/i.test(e.errMsg || e.message || '') ? 'TIMEOUT' : 'NETWORK_ERROR', e.errMsg || e
      .message || null, {
        retryable: true,
        request_id: e.requestID || e.requestId || null,
        data: {
          platform_code: e.errCode || e.code || null
        }
      });
  }
  if (!r || typeof r.code !== 'string') throw error('INTERNAL_ERROR', '接口响应格式无效');
  if (r.code === 'AUTH_REQUIRED') require('./session').invalidate();
  if (r.code !== 'OK') throw error(r.code, r.message, {
    request_id: r.request_id || null,
    retryable: !!r.retryable,
    data: r.data || null
  });
  return r.data;
}
module.exports = {
  callApi,
  createWriteContext,
  writes
};
