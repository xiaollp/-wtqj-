const config = require('../../config/runtime');
const session = require('../../utils/session');
const navigation = require('../../utils/login-route');
const files = require('../../utils/files');
const auth = require('../../services/auth');
const Operation = require('../../utils/operation');
Page({
  data: {mock:config.USE_MOCK,nickname:'',avatarPath:'',busy:false,errorText:'',credentialNote:'',entered:false},
  async onLoad(query) {
    let next = query.next || '';
    try { if (!next.startsWith('/')) next = decodeURIComponent(next); } catch(e) {next='';}
    this.next = navigation.safeTarget(next);
    this.op = new Operation();
    if (config.USE_MOCK) this.setData(require('../../mock/api').localProfile());
    try { if (await session.restore()) await navigation.finish(this.next); } catch(e) { if(!config.USE_MOCK)this.setData({errorText:e.message}); }
  },
  nickname(e) { this.setData({nickname:e.detail.value}); },
  avatar(e) { if(e.detail.avatarUrl) {this.avatarDraft=e.detail.avatarUrl;this.avatarFile=null;this.setData({avatarPath:e.detail.avatarUrl,errorText:''});} },
  avatarError() {this.setData({errorText:'头像未选择，可以重试或直接进入。'});},
  async enter(e) {
    if(this.data.busy)return;
    const ticket = this.ticket = (this.ticket || 0)+1;
    const nickname = String(e?.detail?.value?.nickname ?? this.data.nickname).trim();
    this.setData({busy:true,errorText:'',nickname});
    try {
      if(nickname.length>64)throw new Error('昵称最多 64 字符');
      if(config.USE_MOCK && !session.get()) {
        const result = await require('../../utils/native-login').probe();
        if(ticket!==this.ticket)return;
        this.setData({credentialNote:result.message});
        await session.startOffline();
      } else await session.ensure({retry:true});
      this.setData({entered:true});
      const params={};
      if(nickname && nickname!==session.get().nickname)params.nickname=nickname;
      if(this.avatarDraft) {
        if(!this.avatarFile)this.avatarFile=(await files.uploadImage(this.avatarDraft)).file_id;
        params.avatar_file_id=this.avatarFile;
      }
      if(Object.keys(params).length)session.set((await this.op.run('auth.profile',params,auth.profile)).user);
      await navigation.finish(this.next);
    } catch(err) {this.setData({errorText:err.message || err.errMsg || '暂时无法进入，请重试'});}
    finally {if(ticket===this.ticket)this.setData({busy:false});}
  },
  cancel() {if(this.data.entered)return;this.ticket=(this.ticket||0)+1;this.setData({busy:false,errorText:'已取消，可随时重新进入。'});},
  async skipProfile() {if(this.data.busy || !session.get())return;try{await navigation.finish(this.next);}catch(e){this.setData({errorText:'页面打开失败，请重试'});}},
  privacy() {wx.showModal({title:'使用说明',content:config.USE_MOCK?'头像、昵称和业务记录仅保存在当前设备。离线体验没有验证微信身份，分享不会同步另一设备的数据。退出保留记录；清除小程序数据将删除本地记录。':'头像昵称为选填资料；身份由团队云函数验证。分享内容按服务端权限展示。',showCancel:false});}
});
