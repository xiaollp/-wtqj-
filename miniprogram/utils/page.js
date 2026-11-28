const session = require('./session');
const {
  showError,
  error
} = require('./errors');
const Operation = require('./operation');
const routes = require('./routes');
const config = require('../config/runtime');

function define(spec) {
  const defaults = {
    data: {
      busy: false,
      loading: false,
      errorText: '',
      mock: config.USE_MOCK,
      user: null,
      writable: false,
      unknown: false
    },
    onLoad(query) {
      this.query = query || {};
      this.op = new Operation();
      if (spec.init) spec.init.call(this, query || {});
    },
    async onShow() {
      if (config.USE_MOCK && !session.get()) {
        try { await session.restore(); } catch (e) { this.setData({loginError:e.message}); }
        if (!session.get()) {
          const loginRoute = require('./login-route');
          loginRoute.requireWelcome(loginRoute.currentTarget(this));
          return;
        }
      }
      if (!config.USE_MOCK && !session.get()) {
        this.setData({
          loginLoading: true,
          loginError: ''
        });
        try {
          await session.ensure();
        } catch (e) {
          this.setData({
            loginError: e.message,
            loginCode: e.code,
            user: null,
            writable: false
          });
          return;
        } finally {
          this.setData({
            loginLoading: false
          });
        }
      }
      const user = session.get();
      if (user) {
        const key = user.user_id + '|' + this.route + '|' + JSON.stringify(this.query || {});
        this.op = session.operation(key, () => new Operation(key));
      }
      this.setData({
        unknown: !!(this.op && this.op.pending && this.op.pending.unknown)
      });
      this.setData({
        user,
        loginError: '',
        loginCode: '',
        writable: session.canWrite()
      });
      if (!user || user.account_status === 'BANNED') {
        this.setData({
          application: null,
          items: [],
          progress: null
        });
        return;
      }
      if (this.refresh) this.refresh();
    },
    async retryLogin() {
      this.setData({
        loginLoading: true,
        loginError: ''
      });
      try {
        await session.ensure({
          retry: true
        });
        await this.onShow();
      } catch (e) {
        this.setData({
          loginError: e.message,
          loginCode: e.code,
          user: null,
          writable: false
        });
      } finally {
        this.setData({
          loginLoading: false
        });
      }
    },
    onPullDownRefresh() {
      const user = session.get();
      if (!user || user.account_status === 'BANNED') {
        wx.stopPullDownRefresh();
        return;
      }
      Promise.resolve().then(() => this.refresh && this.refresh()).finally(() => wx.stopPullDownRefresh());
    },
    nav(e) {
      routes.go(e.currentTarget.dataset.route, e.currentTarget.dataset.id ? {
        application_id: e.currentTarget.dataset.id
      } : {});
    },
    field(e) {
      if (this.data.unknown) return;
      this.setData({
        [e.currentTarget.dataset.field]: e.detail.value
      });
    },
    async read(fn) {
      if (this.data.loading) return;
      this.setData({
        loading: true,
        errorText: ''
      });
      try {
        return await fn();
      } catch (e) {
        if (['ACCESS_DENIED', 'AUTH_REQUIRED', 'ACCOUNT_RESTRICTED'].includes(e.code)) this.setData({
          application: null,
          progress: null,
          items: []
        });
        this.setData({
          errorText: e.message
        });
        showError(e);
      } finally {
        this.setData({
          loading: false
        });
      }
    },
    async write(action, params, fn, done) {
      if (this.data.busy) return;
      if (action !== 'auth.login' && !session.canWrite()) {
        showError(error('ACCOUNT_RESTRICTED'));
        return;
      }
      this.setData({
        busy: true,
        errorText: ''
      });
      try {
        const result = await this.op.run(action, params, fn);
        this.setData({
          unknown: false
        });
        wx.showToast({
          title: config.USE_MOCK ? '模拟操作成功' : '操作成功',
          icon: 'success'
        });
        if (done) await done(result);
        return result;
      } catch (e) {
        this.setData({
          unknown: !!(this.op.pending && this.op.pending.unknown),
          errorText: e.message
        });
        if (['STATE_CONFLICT', 'APPLICATION_CLOSED', 'DUPLICATE_OPINION'].includes(e.code) && this
          .refresh)
          await this.refresh();
        showError(e);
      } finally {
        this.setData({
          busy: false
        });
      }
    },
    retryUnknown() {
      const pending = this.op.pending;
      if (!pending) return;
      if (pending.retryable === false) {
        showError(error('REQUEST_EXPIRED', '此错误不允许直接重试，请先查询申请或邀请现状，并联系后端核对请求结果'));
        return;
      }
      this.write(pending.action, pending.params, require('./api').callApi.bind(null, pending.action),
      async r => {
          if (this.afterWrite) await this.afterWrite(r);
          else if (this.refresh) await this.refresh();
        });
    },
    copyShare() {
      wx.setClipboardData({
        data: this.data.sharePath
      });
    },
    onShareAppMessage() {
      return {
        title: '邀请你参与消费审批',
        path: this.data.sharePath || routes.routes.home,
        imageUrl: '/images/default-goods-image.png'
      };
    }
  };
  const result = Object.assign({}, defaults, spec);
  result.data = Object.assign({}, defaults.data, spec.data);
  delete result.init;
  Page(result);
}
const status = {
  PENDING: '待审批',
  APPROVED: '已通过',
  REJECTED: '已拒绝',
  WITHDRAWN: '已撤回',
  EXPIRED: '已失效'
};

function decorate(a) {
  return Object.assign({}, a, {
    statusText: status[a.status] || a.status,
    priceText: (a.price_cent / 100).toFixed(2),
    deadlineText: new Date(a.approval_deadline).toLocaleString(),
    validityText: a.consume_expires_at ? new Date(a.consume_expires_at).toLocaleString() : '未设置'
  });
}
async function allFriends(selected = []) {
  const service = require('../services/friends');
  let items = [],
    cursor;
  do {
    const r = await service.list(Object.assign({
      limit: 50
    }, cursor ? {
      cursor
    } : {}));
    items = items.concat(r.items);
    cursor = r.next_cursor;
  } while (cursor);
  return items.map(x => Object.assign({}, x, {
    checked: selected.includes(x.user_id)
  }));
}
module.exports = {
  define,
  decorate,
  allFriends
};
