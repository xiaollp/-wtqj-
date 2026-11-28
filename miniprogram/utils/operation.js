const {
  createWriteContext
} = require('./api');
const {
  error
} = require('./errors');
// 操作槽保存原始参数和键。未知结果时禁止修改后另建请求。
class Operation {
  constructor(storageKey) {
    this.pending = null;
    this.busy = false;
    this.storageKey = storageKey;
    try {
      if (storageKey && typeof wx !== 'undefined') this.pending = wx.getStorageSync('a_pending:' +
        storageKey) || null;
    } catch (e) {}
    if (this.pending) this.pending.unknown = true;
  }
  save() {
    if (!this.storageKey || typeof wx === 'undefined') return;
    try {
      wx.setStorageSync('a_pending:' + this.storageKey, this.pending);
    } catch (e) { /* 页面内原始操作槽仍保留；不得因此重发业务请求 */ }
  }
  async run(action, params, fn) {
    if (this.busy) throw error('VALIDATION_FAILED', '请求正在处理中');
    const snapshot = JSON.stringify(params);
    if (this.pending && this.pending.unknown && (this.pending.action !== action || this.pending.snapshot !==
        snapshot)) throw error('VALIDATION_FAILED', '上次结果未知，请先重试原请求并查询现状');
    if (!this.pending || this.pending.snapshot !== snapshot || this.pending.action !== action) this.pending = {
      action,
      snapshot,
      params: JSON.parse(snapshot),
      context: createWriteContext()
    };
    this.busy = true;
    this.save();
    try {
      const result = await fn(this.pending.params, {
        writeContext: this.pending.context
      });
      this.pending = null;
      return result;
    } catch (e) {
      if (['NETWORK_ERROR', 'TIMEOUT', 'DEPENDENCY_UNAVAILABLE', 'INTERNAL_ERROR'].includes(e.code)) {
        this.pending.unknown = true;
        this.pending.retryable = e.retryable !== false;
      } else if (!e.retryable) this.pending = null;
      throw e;
    } finally {
      this.busy = false;
      this.save();
    }
  }
}
module.exports = Operation;
