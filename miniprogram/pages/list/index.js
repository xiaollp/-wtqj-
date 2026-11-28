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
define({
  data: {
    items: [],
    cursor: null,
    filters: ['全部', 'PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN', 'EXPIRED'],
    filterIndex: 0
  },
  refresh() {
    return this.load(false);
  },
  more() {
    if (this.data.cursor) this.load(true);
  },
  onReachBottom() {
    this.more();
  },
  filter(e) {
    this.setData({
      filterIndex: Number(e.detail.value),
      items: [],
      cursor: null
    });
    this.refresh();
  },
  load(append) {
    return this.read(async() => {
      const p = {
        limit: 20
      };
      if (append) p.cursor = this.data.cursor;
      if (this.data.filterIndex) p.status = this.data.filters[this.data.filterIndex];
      const r = await applications.list(p);
      this.setData({
        items: (append ? this.data.items : []).concat(r.items.map(x => decorate(x))),
        cursor: r.next_cursor
      });
    });
  },
  open(e) {
    const i = this.data.items[e.currentTarget.dataset.index];
    routes.go('detail', {
      application_id: i.application_id
    });
  },
  accept(e) {
    const i = this.data.items[e.currentTarget.dataset.index];
    this.write('applications.acceptInvitation', {
      invitation_id: i.invitation_id
    }, applications.acceptInvitation, r => routes.go('detail', {
      application_id: r.application_id
    }));
  },
  afterWrite(r) {
    if (r.application_id) routes.go('detail', {
      application_id: r.application_id
    });
  }
});
