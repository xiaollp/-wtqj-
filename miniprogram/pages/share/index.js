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
define({
  data: {
    application: null,
    friends: [],
    selectedIds: [],
    sharePath: '',
    invitations: [],
    cursor: null
  },
  refresh() {
    return this.read(async() => {
      this.setData({
        application: null
      });
      const r = await applications.get({
        application_id: this.query.application_id
      });
      v.check(r.application.owner.user_id === session.get().user_id, '仅发起人可创建分享');
      const i = await applications.invitations({
        direction: 'SENT',
        limit: 20
      });
      this.setData({
        application: r.application,
        friends: await allFriends(this.data.selectedIds),
        invitations: i.items.filter(x => x.application_id === this.query.application_id),
        cursor: i.next_cursor
      });
    });
  },
  more() {
    if (this.data.cursor) this.read(async() => {
      const r = await applications.invitations({
        direction: 'SENT',
        limit: 20,
        cursor: this.data.cursor
      });
      this.setData({
        invitations: this.data.invitations.concat(r.items.filter(x => x.application_id === this.query
          .application_id)),
        cursor: r.next_cursor
      });
    });
  },
  selectPeople(e) {
    if (!this.data.unknown) this.setData({
      selectedIds: e.detail.ids || e.detail.value
    });
  },
  async afterWrite(r) {
    if (r.share_path) this.setData({
      sharePath: r.share_path
    });
    await this.refresh();
  },
  share() {
    try {
      v.people(this.data.selectedIds, 1, 10);
      this.write('applications.share', {
        application_id: this.query.application_id,
        expected_version: this.data.application.version,
        receiver_ids: this.data.selectedIds
      }, applications.share, r => this.afterWrite(r));
    } catch (e) {
      showError(e);
    }
  }
});
