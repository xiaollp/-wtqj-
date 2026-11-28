// 仅 Node 测试使用；不会编译到 miniprogram，也不操作设备中的离线数据库。
const mock = require('../miniprogram/mock/api');
const reset = () => mock.reset(['a', 'b', 'c', 'd'].map(x => ({
  user_id: 'demo_' + x, nickname: '测试参与者 ' + x.toUpperCase(),
  avatar_file_id: null, account_status: 'NORMAL', created_at: Date.now(), updated_at: Date.now()
})));
module.exports = {...mock, reset};
