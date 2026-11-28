const routes = {
  login: '/pages/login/index',
  home: '/pages/home/index',
  profile: '/pages/profile/index',
  friends: '/pages/friends/index',
  friendAccept: '/pages/friend-accept/index',
  create: '/pages/create/index',
  list: '/pages/list/index',
  detail: '/pages/detail/index',
  share: '/pages/share/index',
  accept: '/pages/accept/index',
  approval: '/pages/approval/index',
  history: '/pages/history/index',
  review: '/pages/review/index',
  inbox: '/pages/inbox/index',
  groups: '/pages/groups/index',
  ranking: '/pages/comments/ranking'
};
// B 模板页以 mode=pick 打开，通过 templateSelected({template_id,content}) 回填。
const external = {
  artifacts: '/pages/artifacts/index',
  templates: '/pages/comments/templates',
  groupSelect: '/pages/groups/select',
  templateSelect: '/pages/comments/templates',
  statistics: '/pages/statistics/index',
  notifications: '/pages/notifications/index',
  summary: '/pages/artifacts/detail',
  memorial: '/pages/artifacts/detail'
};

function url(name, params = {}) {
  const path = routes[name] || external[name];
  if (!path) return null;
  return path + '?' + Object.keys(params).map(k => encodeURIComponent(k) + '=' + encodeURIComponent(params[k]))
    .join('&');
}

function go(name, params = {}, events) {
  const u = url(name, params);
  if (!u) {
    wx.showToast({
      title: '该模块待组员接入',
      icon: 'none'
    });
    return;
  }
  const tab = ['home', 'profile', 'groups', 'ranking'].includes(name);
  wx[tab ? 'switchTab' : 'navigateTo'](tab ? {
    url: u.split('?')[0]
  } : {
    url: u,
    events: events || {}
  });
}
module.exports = {
  routes,
  external,
  url,
  go
};
