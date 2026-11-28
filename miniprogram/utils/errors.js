const messages = {
  AUTH_REQUIRED: '请先登录',
  ACCESS_DENIED: '无权查看此内容',
  VALIDATION_FAILED: '请检查填写内容',
  ACCOUNT_RESTRICTED: '账号受限，无法进行此操作',
  APPLICATION_CLOSED: '申请已结束，请刷新',
  STATE_CONFLICT: '记录已更新，请刷新后重新确认',
  DUPLICATE_OPINION: '你已提交审批意见',
  IDEMPOTENCY_CONFLICT: '请求参数发生变化，请核对后重新提交',
  CONTENT_REJECTED: '正文未通过审核，请修改',
  CONTENT_CHECK_UNAVAILABLE: '内容审核暂不可用，请稍后重试原请求',
  INVITATION_INVALID: '邀请无效或已过期',
  REQUEST_EXPIRED: '请求已过保留期，请先查询当前状态',
  NETWORK_ERROR: '网络异常，提交结果可能未知',
  TIMEOUT: '请求超时，提交结果可能未知',
  DEPENDENCY_UNAVAILABLE: '依赖服务暂不可用',
  INTERNAL_ERROR: '服务异常，请稍后再试'
};

function error(code, message, extra = {}) {
  return Object.assign(new Error(message || messages[code] || '操作失败'), {
    code,
    request_id: null,
    retryable: false,
    data: null
  }, extra);
}

function showError(e) {
  wx.showModal({
    title: messages[e.code] || '操作失败',
    content: (e.message || '请稍后再试') + (e.request_id ? '\n请求编号：' + e.request_id : ''),
    showCancel: false
  });
}
module.exports = {
  error,
  showError,
  messages
};
