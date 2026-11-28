const {
  define,
  decorate,
  allFriends
} = require('../../utils/page');
const routes = require('../../utils/routes');
const session = require('../../utils/session');
const {
  showError
} = require('../../utils/errors');
const v = require('../../utils/validation');

const applications = require('../../services/applications');
const files = require('../../utils/files');
define({
  data: {
    application: null,
    progress: null,
    date: '',
    time: '23:59'
  },
  init(q) {
    this.setData({
      created: q.created === '1'
    });
  },
  refresh() {
    return this.read(async () => {
      this.setData({
        application: null,
        progress: null
      });
      const r = await applications.get({
        application_id: this.query.application_id
      });
      if (!r.application.permissions.can_view) throw require('../../utils/errors').error(
        'ACCESS_DENIED');
      this.setData({
        application: decorate(r.application),
        progress: r.progress
      });
    });
  },
  to(e) {
    routes.go(e.currentTarget.dataset.route, {
      application_id: this.query.application_id
    });
  },
  preview() {
    files.previewFiles(this.data.application.image_ids).catch(showError);
  },
  copyId() {
    wx.setClipboardData({
      data: this.query.application_id
    });
  },
  async withdraw() {
    const c = await files.invoke('showModal', {
      title: '撤回申请',
      content: '撤回后将不能继续审批，确认撤回？'
    });
    if (c.confirm) this.write('applications.withdraw', {
      application_id: this.query.application_id,
      expected_version: this.data.application.version
    }, applications.withdraw, () => this.refresh());
  },
  async validity() {
    try {
      v.check(this.data.date && this.data.time, '请选择消费有效期');
      const [y, m, d] = this.data.date.split('-').map(Number), [h, n] = this.data.time.split(':').map(
        Number);
      const timestamp = new Date(y, m - 1, d, h, n).getTime();
      v.check(Number.isSafeInteger(timestamp) && timestamp > Date.now(), '请选择未来时间');
      const c = await files.invoke('showModal', {
        title: '设置消费有效期',
        content: new Date(timestamp).toLocaleString()
      });
      if (c.confirm) this.write('applications.setValidity', {
        application_id: this.query.application_id,
        expected_version: this.data.application.version,
        consume_expires_at: timestamp
      }, applications.setValidity, () => this.refresh());
    } catch (e) {
      showError(e);
    }
  }
});
