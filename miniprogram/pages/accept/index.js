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
    card_id: '',
    invitation: null,
    can_accept: false
  },
  init(q) {
    this.setData({
      card_id: q.card_id || ''
    });
  },
  refresh() {
    if (this.data.card_id) this.lookup();
  },
  lookup() {
    return this.read(async() => {
      this.setData({
        invitation: null,
        can_accept: false
      });
      let card_id = this.data.card_id.trim();
      if (card_id.includes('card_id=')) card_id = decodeURIComponent(card_id.split('card_id=')[1].split(
        '&')[0]);
      const r = await applications.getInvitation({
        card_id
      });
      this.setData({
        invitation: r.invitation,
        can_accept: r.can_accept
      });
    });
  },
  accept() {
    this.write('applications.acceptInvitation', {
      invitation_id: this.data.invitation.invitation_id
    }, applications.acceptInvitation, r => this.afterWrite(r));
  },
  afterWrite(r) {
    routes.go('detail', {
      application_id: r.application_id
    });
  },
  view() {
    routes.go('detail', {
      application_id: this.data.invitation.application_id
    });
  }
});
