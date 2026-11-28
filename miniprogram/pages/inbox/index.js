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
  async loadTodos(append) {
    return this.read(async() => {
      const r = await approvals.todos({
        limit: 20,
        ...(append && this.data.todoCursor ? {
          cursor: this.data.todoCursor
        } : {})
      });
      this.setData({
        todos: (append ? this.data.todos || [] : []).concat(r.items.map(decorate)),
        todoCursor: r.next_cursor
      });
    });
  },
  moreTodos() {
    this.loadTodos(true);
  },
  openTodo(e) {
    routes.go('detail', {
      application_id: e.currentTarget.dataset.id
    });
  },
  openId() {
    if (this.data.applicationId) routes.go('detail', {
      application_id: this.data.applicationId.trim()
    });
  },
  data: {
    applicationId: '',
    items: [],
    cursor: null,
    filters: ['全部', 'PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN', 'EXPIRED'],
    filterIndex: 0
  },
  refresh() {
    return this.load(false).then(() => this.loadTodos(false));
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
      p.direction = 'RECEIVED';
      const r = await applications.invitations(p);
      this.setData({
        items: (append ? this.data.items : []).concat(r.items.map(x => x)),
        cursor: r.next_cursor
      });
    });
  },
  open(e) {
    const i = this.data.items[e.currentTarget.dataset.index];
    if (i.status === 'ACCEPTED') routes.go('detail', {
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
