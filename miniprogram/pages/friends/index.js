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

const friends = require('../../services/friends');
define({
  data: {
    items: [],
    invitations: [],
    cursor: null,
    direction: 'SENT',
    sharePath: ''
  },
  refresh() {
    return this.read(async () => {
      const r = await friends.list({
        limit: 20
      });
      const i = await friends.invitations({
        direction: this.data.direction,
        limit: 20
      });
      this.setData({
        items: r.items,
        cursor: r.next_cursor,
        invitations: i.items,
        inviteCursor: i.next_cursor
      });
    });
  },
  more() {
    if (this.data.cursor) this.read(async () => {
      const r = await friends.list({
        limit: 20,
        cursor: this.data.cursor
      });
      this.setData({
        items: this.data.items.concat(r.items),
        cursor: r.next_cursor
      });
    });
  },
  moreInvites() {
    if (this.data.inviteCursor) this.read(async () => {
      const r = await friends.invitations({
        direction: this.data.direction,
        limit: 20,
        cursor: this.data.inviteCursor
      });
      this.setData({
        invitations: this.data.invitations.concat(r.items),
        inviteCursor: r.next_cursor
      });
    });
  },
  direction(e) {
    this.setData({
      direction: e.detail.value
    });
    this.refresh();
  },
  create() {
    this.write('friends.createInvitation', {}, friends.createInvitation, r => this.afterWrite(r));
  },
  onShareAppMessage() {
    return {
      title: '邀请你成为应用内好友',
      path: this.data.sharePath || routes.routes.home,
      imageUrl: '/images/default-goods-image.png'
    };
  },
  async afterWrite(r) {
    if (r.share_path) this.setData({
      sharePath: r.share_path
    });
    await this.refresh();
  },
  confirm(e) {
    this.write('friends.confirmInvitation', {
      invitation_id: e.currentTarget.dataset.id,
      decision: e.currentTarget.dataset.decision
    }, friends.confirmInvitation, () => this.refresh());
  }
});
