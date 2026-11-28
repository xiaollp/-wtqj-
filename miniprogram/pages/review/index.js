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
const reviews = require('../../services/reviews');
const files = require('../../utils/files');
define({
  data: {
    application: null,
    progress: null,
    friends: [],
    selectedIds: [],
    rules: ['ALL_APPROVE', 'ONE_VETO'],
    ruleIndex: 0
  },
  refresh() {
    return this.read(async() => {
      this.setData({
        application: null,
        progress: null
      });
      const r = await applications.get({
        application_id: this.query.application_id
      });
      this.setData({
        application: decorate(r.application),
        progress: r.application.mode === 'JOINT' ? await reviews.progress({
          application_id: this.query.application_id
        }) : r.progress,
        friends: await allFriends(this.data.selectedIds)
      });
    });
  },
  selectPeople(e) {
    if (!this.data.unknown) this.setData({
      selectedIds: e.detail.ids || e.detail.value
    });
  },
  async start() {
    try {
      v.people(this.data.selectedIds, 2, 3);
      const c = await files.invoke('showModal', {
        title: '开启会审',
        content: '提交后名单锁定，原普通分享邀请关闭。是否确认？'
      });
      if (c.confirm) this.write('reviews.start', {
        application_id: this.query.application_id,
        expected_version: this.data.application.version,
        approver_ids: this.data.selectedIds,
        rule: this.data.rules[this.data.ruleIndex]
      }, reviews.start, () => this.refresh());
    } catch (e) {
      showError(e);
    }
  }
});
