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
    token: '',
    result: ''
  },
  init(q) {
    this.setData({
      token: q.token || ''
    });
  },
  refresh() {},
  afterWrite() {
    this.setData({
      result: '已领取，请等待发起人确认。此时尚未成为好友。'
    });
  },
  claim() {
    try {
      let token = this.data.token.trim();
      if (token.includes('token=')) token = decodeURIComponent(token.split('token=')[1].split('&')[0]);
      v.check(token.length >= 32 && token.length <= 128, '请输入有效 token 或邀请路径');
      this.write('friends.claimInvitation', {
        token
      }, friends.claimInvitation, () => this.afterWrite());
    } catch (e) {
      showError(e);
    }
  }
});
