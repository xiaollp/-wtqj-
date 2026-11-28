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
const approvals = require('../../services/approvals');
const files = require('../../utils/files');
define({
  data: {
    application: null,
    decision: 'APPROVE',
    comment: ''
  },
  refresh() {
    return this.read(async() => {
      this.setData({
        application: null
      });
      const r = await applications.get({
        application_id: this.query.application_id
      });
      this.setData({
        application: decorate(r.application)
      });
    });
  },
  decide(e) {
    if (!this.data.unknown) this.setData({
      decision: e.detail.value
    });
  },
  template() {
    routes.go('templateSelect', {
      mode: 'pick'
    }, {
      templateSelected: r => {
        if (!this.data.unknown && typeof(r.content || r.text) === 'string') this.setData({
          comment: (r.content || r.text).slice(0, 500),
          decision: 'REJECT'
        });
      }
    });
  },
  afterWrite() {
    routes.go('detail', {
      application_id: this.query.application_id
    });
  },
  async submit() {
    try {
      const a = this.data.application;
      v.check(a && a.permissions.can_approve && a.owner.user_id !== this.data.user.user_id, '当前没有审批资格');
      const p = {
        application_id: a.application_id,
        expected_version: a.version,
        decision: this.data.decision
      };
      if (p.decision === 'REJECT') p.comment = this.data.comment.trim();
      v.opinion(p);
      const c = await files.invoke('showModal', {
        title: '确认审批意见',
        content: p.decision === 'APPROVE' ? '确认同意此申请？' : '确认拒绝？提交的最终正文仍需通过服务端审核。'
      });
      if (c.confirm) this.write('approvals.submit', p, approvals.submit, () => this.afterWrite());
    } catch (e) {
      showError(e);
    }
  }
});
