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

const auth = require('../../services/auth');
const config = require('../../config/runtime');
const files = require('../../utils/files');
define({
  data: {
    nickname: '',
    avatar_file_id: '',
    avatarPath: ''
  },
  async refresh() {
    this.setData({nickname:session.get().nickname || ''});
    const id=session.get().avatar_file_id;
    if(id){try{const r=await require('../../services/support').getFileUrls({file_ids:[id]});this.setData({avatarPath:r.items[0].url});}catch(e){this.setData({avatarPath:''});}}
  },
  logout() {
    if(this.data.busy || this.data.unknown)return;
    wx.showModal({title:'退出当前体验？',content:'本设备的资料和申请记录会保留。',success:r=>{if(r.confirm){try{session.logout();wx.reLaunch({url:'/pages/login/index'});}catch(e){showError(e);}}}});
  },
  afterWrite(r) {
    if (r.user) {
      session.set(r.user);
      this.setData({
        user: r.user,
        writable: session.canWrite(),
        nickname: r.user.nickname || '',
        avatar_file_id: ''
      });
    }
  },
  login() {
    if (!config.USE_MOCK) {
      session.invalidate();
      this.retryLogin();
      return;
    }
    this.write('auth.login', {}, auth.login, r => this.afterWrite(r));
  },
  async avatar(e) {
    if (this.data.uploading) return;
    this.setData({
      uploading: true
    });
    try {
      if (!e.detail.avatarUrl) return;
      const f = await files.uploadImage(e.detail.avatarUrl);
      this.setData({
        avatar_file_id: f.file_id,
        avatarPath: e.detail.avatarUrl
      });
    } catch (e) {
      if (!/cancel/.test(e.errMsg || '')) showError(e);
    } finally {
      this.setData({
        uploading: false
      });
    }
  },
  previewAvatar() {
    const id = this.data.avatar_file_id || this.data.user.avatar_file_id;
    if (id) files.previewFiles([id]).catch(showError);
  },
  save() {
    try {
      const nickname = this.data.nickname.trim();
      v.check(nickname.length <= 64, '昵称最多 64 字符');
      const p = {};
      if (nickname) p.nickname = nickname;
      if (this.data.avatar_file_id) p.avatar_file_id = this.data.avatar_file_id;
      v.check(Object.keys(p).length > 0, '请选择头像或填写昵称后保存');
      this.write('auth.profile', p, auth.profile, r => this.afterWrite(r));
    } catch (e) {
      showError(e);
    }
  }
});
