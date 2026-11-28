const LOGIN = '/pages/login/index';
const routes = require('./routes');
const allowed = new Set(Object.values(routes.routes).concat(Object.values(routes.external), ['/pages/groups/invitation','/pages/friends/accept','/pages/applications/invitation','/pages/applications/detail']));
let redirecting = false;
function safeTarget(path) {
  if (typeof path !== 'string') return '/pages/home/index';
  const route = path.split('?')[0];
  return route !== LOGIN && allowed.has(route) ? path : '/pages/home/index';
}
function requireWelcome(path) {
  if (redirecting) return;
  redirecting = true;
  wx.reLaunch({url: LOGIN + '?next=' + encodeURIComponent(safeTarget(path)), complete: () => {redirecting = false;}});
}
function currentTarget(page) {
  return '/' + page.route + '?' + Object.entries(page.query || page.options || {}).map(([k,v]) => encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&');
}
function finish(path) {
  const url = safeTarget(path);
  const tab = ['home','profile','groups','ranking'].some(x => routes.routes[x] === url.split('?')[0]);
  return new Promise((resolve,reject) => wx[tab ? 'switchTab' : 'reLaunch']({url: tab ? url.split('?')[0] : url, success: resolve, fail: reject}));
}
module.exports = {requireWelcome, currentTarget, finish, safeTarget};
