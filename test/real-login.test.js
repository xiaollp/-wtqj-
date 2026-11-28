'use strict';
// 离线微信 SDK 桩：仅验证真实模式代码，不作为真实微信登录证据。
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(__dirname, '../miniprogram');
const self = status => ({user_id: 'server-issued-id', nickname: null, avatar_file_id: null, account_status: status || 'NORMAL'});
const ok = data => ({result: {code: 'OK', data, request_id: 'stub-request'}});
function setup(handler, env = 'offline-sdk-stub') {
  for (const name of Object.keys(require.cache)) if (name.startsWith(root + path.sep)) delete require.cache[name];
  const config = require(root + '/config/runtime');
  config.USE_MOCK = false; // 本交付默认离线；此测试显式检查真实适配器。
  config.CLOUD_ENV = env;
  const calls = [], inits = [];
  global.wx = {cloud: {init: options => inits.push(options), callFunction: async request => {calls.push(request); return handler(request);}}};
  return {calls, inits, config, session: require(root + '/utils/session'), api: require(root + '/utils/api')};
}
test('真实模式离线桩：并发登录只调用一次，空昵称头像允许登录', async () => {
  const t = setup(async () => ok({user: self()}));
  const result = await Promise.all([t.session.ensure(), t.session.ensure(), t.session.ensure()]);
  assert.equal(t.calls.length, 1);
  assert.equal(t.inits.length, 1);
  assert.equal(t.inits[0].env, 'offline-sdk-stub');
  assert.equal(t.calls[0].name, 'api');
  assert.equal(t.calls[0].data.action, 'auth.login');
  assert.deepEqual(Object.keys(t.calls[0].data.params), ['idempotency_key']);
  assert.ok(t.calls[0].data.params.idempotency_key.length <= 64);
  assert.equal(result[0].user_id, self().user_id);
  assert.ok(!Object.keys(require.cache).some(name => name.includes(path.sep+'mock'+path.sep)), '真实模式不得加载 Mock 用户');
  await t.session.ensure();
  assert.equal(t.calls.length, 1);
});
test('真实模式离线桩：超时不回退，用户重试保留原登录幂等键', async () => {
  let fail = true;
  const t = setup(async () => {if (fail) throw {errMsg: 'cloud.callFunction:fail timeout', errCode: -1}; return ok({user:self()});});
  await assert.rejects(() => t.session.ensure(), e => e.code === 'TIMEOUT' && e.data.platform_code === -1);
  assert.equal(t.session.get(), null);
  await assert.rejects(() => t.session.ensure(), e => e.code === 'TIMEOUT');
  assert.equal(t.calls.length, 1);
  fail = false;
  await t.session.ensure({retry:true});
  assert.equal(t.calls[0].data.params.idempotency_key, t.calls[1].data.params.idempotency_key);
  assert.equal(t.session.get().user_id, self().user_id);
  assert.equal(t.config.USE_MOCK, false);
});
test('真实模式离线桩：缺环境阻止调用，修复配置后能重试', async () => {
  const t = setup(async () => ok({user:self()}), '');
  await assert.rejects(() => t.session.ensure(), e => e.code === 'DEPENDENCY_UNAVAILABLE');
  assert.equal(t.calls.length, 0);
  assert.equal(t.session.get(), null);
  t.config.CLOUD_ENV = 'offline-sdk-stub';
  await t.session.ensure({retry:true});
  assert.equal(t.calls.length, 1);
});
test('真实模式离线桩：云函数不存在保留微信错误，不产生 Mock 用户', async () => {
  const t = setup(async () => {throw {errCode:-501000,errMsg:'cloud.callFunction:fail function not found'};});
  await assert.rejects(() => t.session.ensure(), e => e.code === 'NETWORK_ERROR' && /function not found/.test(e.message));
  assert.equal(t.session.get(), null);
});
test('真实模式离线桩：无效 UserSelf 与服务端错误不能视为登录成功', async () => {
  let response = ok({user:{nickname:'虚假成功'}});
  const t = setup(async () => response);
  await assert.rejects(() => t.session.ensure(), e => e.code === 'INTERNAL_ERROR');
  assert.equal(t.session.get(), null);
  response = {result:{code:'DEPENDENCY_UNAVAILABLE',message:'数据库尚未准备',request_id:'actual-request',retryable:true}};
  await assert.rejects(() => t.session.ensure({retry:true}), e => e.message === '数据库尚未准备' && e.request_id === 'actual-request');
  assert.equal(t.session.get(), null);
});
test('真实模式离线桩：业务查询等待登录，禁止客户端声明身份', async () => {
  const t = setup(async r => ok(r.data.action === 'auth.login' ? {user:self()} : {items:[]}));
  await t.api.callApi('friends.list');
  assert.deepEqual(t.calls.map(r => r.data.action), ['auth.login', 'friends.list']);
  for (const params of [{user_id:'forged'}, {openid:'forged'}]) await assert.rejects(() => t.api.callApi('friends.list',params), e => e.code === 'VALIDATION_FAILED');
  assert.equal(t.calls.length, 2);
});
test('真实模式离线桩：受限及封禁状态来自服务端，禁止前端写操作', async () => {
  for (const status of ['LIMITED','BANNED']) {
    const t = setup(async () => ok({user:self(status)}));
    assert.equal((await t.session.ensure()).account_status, status);
    assert.equal(t.session.canWrite(), false);
  }
});
test('真实模式离线桩：邀请冷启动登录失败后保留邀请和输入，重试恢复', async () => {
  let fail = true;
  const t = setup(async () => {if(fail)throw {errMsg:'timeout'};return ok({user:self()});});
  let definition;
  global.Page = value => {definition=value;};
  require(root+'/utils/page').define({data:{text:'未提交内容'},init(query){this.setData({token:query.token});},refresh(){this.setData({refreshed:true});}});
  const page = {...definition, data:{...definition.data},route:'test-invite',setData(value){Object.assign(this.data,value);}};
  page.onLoad({token:'opaque-invitation'});
  await page.onShow();
  assert.equal(page.data.user, null);
  assert.equal(page.data.loginCode, 'TIMEOUT');
  assert.equal(page.data.token, 'opaque-invitation');
  assert.equal(page.data.text, '未提交内容');
  fail=false;
  await page.retryLogin();
  assert.equal(page.data.user.user_id,self().user_id);
  assert.equal(page.data.loginError,'');
  assert.equal(page.data.refreshed,true);
});
test('真实模式离线桩：B 页面首次失败后显式重新请求可恢复登录',async()=>{
  let fail=true;
  const t=setup(async r=>{if(fail)throw {errMsg:'timeout'};return ok(r.data.action==='auth.login'?{user:self()}:{items:[]});});
  const legacy=require(root+'/shared/api');
  await assert.rejects(()=>legacy.callApi('groups.list'));
  fail=false;
  await legacy.callApi('groups.list');
  assert.deepEqual(t.calls.map(r=>r.data.action),['auth.login','auth.login','groups.list']);
  assert.equal(t.calls[0].data.params.idempotency_key,t.calls[1].data.params.idempotency_key);
});
