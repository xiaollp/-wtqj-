require('../miniprogram/config/runtime').USE_MOCK=true;
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../miniprogram');
let count = 0;

function test(name, fn) {
  return Promise.resolve().then(fn).then(() => {
    count++;
    console.log('PASS ' + name);
  });
}
global.wx = {
  getStorageSync: () => null,
  setStorageSync: () => {},
  getFileSystemManager: () => ({saveFile: o => o.success({savedFilePath:'/saved/test-image.jpg'})}),
  showModal: () => {},
  showToast: () => {}
};
const {
  callApi,
  createWriteContext
} = require(root + '/utils/api');
const mock = require('../tests/mock-harness');
const session = require(root + '/utils/session');
const Operation = require(root + '/utils/operation');
const config = require(root + '/config/runtime');
const validation = require(root + '/utils/validation');
const write = (a, p = {}, ctx = createWriteContext()) => callApi(a, p, {
  writeContext: ctx
});
const fail = (fn, code) => assert.rejects(fn, e => e.code === code);
const login = async id => {
  mock.switchUser(id);
  const r = await write('auth.login');
  session.set(r.user);
};
const fresh = () => ({
  description: '课程用键盘',
  price_cent: 29900,
  tag: '数码',
  image_ids: [],
  approval_hours: 24,
  mode: 'NORMAL'
});
async function befriend(a, b) {
  await login(a);
  const i = await write('friends.createInvitation');
  await login(b);
  await write('friends.claimInvitation', {
    token: i.share_path.split('token=')[1]
  });
  await login(a);
  await write('friends.confirmInvitation', {
    invitation_id: i.invitation_id,
    decision: 'ACCEPT'
  });
}

function loadPage(name) {
  const route = name.includes('/') ? name : name + '/index';
  let spec;
  global.Page = p => {
    spec = p;
  };
  delete require.cache[require.resolve(root + '/pages/' + route + '.js')];
  require(root + '/pages/' + route + '.js');
  const page = Object.assign({}, spec, {
    data: JSON.parse(JSON.stringify(spec.data || {})),
    setData(p) {
      Object.assign(this.data, p);
    }
  });
  return page;
}
(async() => {
  await test('项目 JSON、JS 语法、页面注册、require 路径与 WXML 事件', () => {
    const config = JSON.parse(fs.readFileSync(path.resolve(root, '../project.config.json')));
    assert.equal(config.miniprogramRoot, 'miniprogram/');
    const walk = d => fs.readdirSync(d, {
      withFileTypes: true
    }).flatMap(f => f.isDirectory() ? walk(path.join(d, f.name)) : [path.join(d, f.name)]);
    for (const f of walk(root)) {
      if (f.endsWith('.json')) JSON.parse(fs.readFileSync(f));
      if (f.endsWith('.js')) {
        const s = fs.readFileSync(f, 'utf8');
        new vm.Script(s, {
          filename: f
        });
        for (const m of s.matchAll(/require\(['"](\.[^'"]+)['"]\)/g)) assert.ok(fs.existsSync(path.resolve(
          path.dirname(f), m[1] + '.js')) || fs.existsSync(path.resolve(path.dirname(f), m[1],
          'index.js')) || (m[1].endsWith('.json') && fs.existsSync(path.resolve(path.dirname(f), m[1]))), m[1]);
      }
    }
    const app = JSON.parse(fs.readFileSync(root + '/app.json'));
    for (const route of app.pages) {
      for (const ext of ['js', 'json', 'wxml', 'wxss']) assert.ok(fs.existsSync(root + '/' + route +
        '.' + ext), route + '.' + ext);
      if (['pages/index/index', 'pages/example/index'].includes(route)) continue;
      const page = loadPage(route.slice(6));
      const wxml = fs.readFileSync(root + '/' + route + '.wxml', 'utf8');
      for (const m of wxml.matchAll(/(?:bind|catch)(?::)?[a-z]+="([A-Za-z]\w*)"/g)) assert.equal(typeof page[
        m[1]], 'function', route + ' ' + m[1]);
    }
    for (const route of Object.values(require(root + '/utils/routes').routes)) assert.ok(app.pages.includes(
      route.slice(1)), route);
  });
  await test('金额、边界、拒绝理由校验', () => {
    assert.equal(validation.cents('0.01'), 1);
    assert.equal(validation.cents('19.99'), 1999);
    for (const x of ['0', '-1', '1.001', '1e3', 'Infinity', '900719925474099.99']) assert.throws(() =>
      validation.cents(x));
    assert.throws(() => validation.application({ ...fresh(),
      image_ids: Array(10).fill('x')
    }));
    assert.throws(() => validation.opinion({
      decision: 'REJECT',
      comment: ' '
    }));
    assert.throws(() => validation.opinion({
      decision: 'APPROVE',
      comment: 'x'
    }));
  });
  await test('统一传输、所有写 action 强制幂等、查询无键', async() => {
    for (const action of require(root + '/utils/api').writes) await fail(() => callApi(action),
      'VALIDATION_FAILED');
    await fail(() => callApi('friends.list', {
      idempotency_key: 'x'
    }), 'VALIDATION_FAILED');
    await fail(() => callApi('auth.login', {
      idempotency_key: 'other'
    }, {
      writeContext: createWriteContext()
    }), 'IDEMPOTENCY_CONFLICT');
    await fail(() => callApi('friends.list', {
      user_id: 'fake'
    }), 'VALIDATION_FAILED');
    await fail(() => callApi('friends.list', {
      limit: 51
    }), 'VALIDATION_FAILED');
    const keys = Array.from({
      length: 1000
    }, () => createWriteContext().key);
    assert.equal(new Set(keys).size, 1000);
    assert.ok(keys.every(k => k.length <= 64));
  });
  await test('好友创建、领取后无关系、发起人确认', async() => {
    mock.reset();
    await login('demo_a');
    const i = await write('friends.createInvitation');
    await login('demo_b');
    await write('friends.claimInvitation', {
      token: i.share_path.split('token=')[1]
    });
    assert.equal((await callApi('friends.list')).items.length, 0);
    await fail(() => write('friends.confirmInvitation', {
      invitation_id: i.invitation_id,
      decision: 'ACCEPT'
    }), 'INVITATION_INVALID');
    await login('demo_a');
    await write('friends.confirmInvitation', {
      invitation_id: i.invitation_id,
      decision: 'ACCEPT'
    });
    assert.equal((await callApi('friends.list')).items[0].user_id, 'demo_b');
  });
  let app, card;
  await test('创建申请、幂等重放、同键异参', async() => {
    const ctx = createWriteContext();
    app = await write('applications.create', fresh(), ctx);
    assert.deepEqual(await write('applications.create', fresh(), ctx), app);
    await fail(() => write('applications.create', { ...fresh(),
      price_cent: 100
    }, ctx), 'IDEMPOTENCY_CONFLICT');
  });
  await test('定向分享、未接受不可见、第三人无权、接受后审批', async() => {
    card = await write('applications.share', {
      application_id: app.application_id,
      expected_version: 1,
      receiver_ids: ['demo_b']
    });
    await login('demo_c');
    assert.equal((await callApi('applications.getInvitation', {
      card_id: card.card_id
    })).invitation, null);
    await fail(() => callApi('applications.get', {
      application_id: app.application_id
    }), 'ACCESS_DENIED');
    await login('demo_b');
    await fail(() => callApi('applications.get', {
      application_id: app.application_id
    }), 'ACCESS_DENIED');
    const invite = await callApi('applications.getInvitation', {
      card_id: card.card_id
    });
    assert.equal(invite.invitation.description, undefined);
    await write('applications.acceptInvitation', {
      invitation_id: invite.invitation.invitation_id
    });
    const d = await callApi('applications.get', {
      application_id: app.application_id
    });
    assert.ok(d.application.permissions.can_approve);
    const result = await write('approvals.submit', {
      application_id: app.application_id,
      expected_version: d.application.version,
      decision: 'REJECT',
      comment: '已有同类商品'
    });
    assert.equal(result.application_status, 'REJECTED');
    await fail(() => write('approvals.submit', {
      application_id: app.application_id,
      expected_version: result.version,
      decision: 'APPROVE'
    }), 'DUPLICATE_OPINION');
    assert.equal((await callApi('approvals.history')).items.length, 1);
    await login('demo_a');
    assert.equal((await callApi('applications.get', {
      application_id: app.application_id
    })).application.status, 'REJECTED');
  });
  await test('JOINT ALL_APPROVE 收齐后结案、ONE_VETO 立即拒绝', async() => {
    await befriend('demo_a', 'demo_c');
    for (const rule of ['ALL_APPROVE', 'ONE_VETO']) {
      await login('demo_a');
      const a = await write('applications.create', { ...fresh(),
        mode: 'JOINT',
        approver_ids: ['demo_b', 'demo_c'],
        review_rule: rule
      });
      await login('demo_b');
      const r = await write('approvals.submit', {
        application_id: a.application_id,
        expected_version: 1,
        decision: 'REJECT',
        comment: '暂不需要'
      });
      assert.equal(r.application_status, rule === 'ALL_APPROVE' ? 'PENDING' : 'REJECTED');
      if (rule === 'ALL_APPROVE') {
        await login('demo_c');
        const q = await callApi('reviews.progress', {
          application_id: a.application_id
        });
        assert.equal(q.pending_count, 1);
        const r2 = await write('approvals.submit', {
          application_id: a.application_id,
          expected_version: q.version,
          decision: 'APPROVE'
        });
        assert.equal(r2.application_status, 'REJECTED');
      }
    }
  });
  await test('版本冲突、本人不可审批、开启会审、撤回', async() => {
    await login('demo_a');
    const a = await write('applications.create', fresh());
    await fail(() => write('approvals.submit', {
      application_id: a.application_id,
      expected_version: 1,
      decision: 'APPROVE'
    }), 'ACCESS_DENIED');
    await fail(() => write('applications.withdraw', {
      application_id: a.application_id,
      expected_version: 99
    }), 'STATE_CONFLICT');
    const r = await write('reviews.start', {
      application_id: a.application_id,
      expected_version: 1,
      approver_ids: ['demo_b', 'demo_c'],
      rule: 'ALL_APPROVE'
    });
    assert.equal(r.version, 2);
    const d = await callApi('applications.get', {
      application_id: a.application_id
    });
    assert.equal(d.application.mode, 'JOINT');
    await write('applications.withdraw', {
      application_id: a.application_id,
      expected_version: d.application.version
    });
    assert.equal((await callApi('applications.get', {
      application_id: a.application_id
    })).application.permissions.can_approve, false);
  });
  await test('通过后有效期设置与到期状态', async() => {
    await login('demo_a');
    const a = await write('applications.create', { ...fresh(),
      mode: 'JOINT',
      approver_ids: ['demo_b', 'demo_c'],
      review_rule: 'ALL_APPROVE'
    });
    await login('demo_b');
    await write('approvals.submit', {
      application_id: a.application_id,
      expected_version: 1,
      decision: 'APPROVE'
    });
    await login('demo_c');
    await write('approvals.submit', {
      application_id: a.application_id,
      expected_version: 2,
      decision: 'APPROVE'
    });
    await login('demo_a');
    const r = await write('applications.setValidity', {
      application_id: a.application_id,
      expected_version: 3,
      consume_expires_at: Date.now() + 10000
    });
    assert.equal(r.status, 'APPROVED');
    const now = Date.now;
    Date.now = () => now() + 20000;
    try {
      const d = await callApi('applications.get', {
        application_id: a.application_id
      });
      assert.equal(d.application.status, 'EXPIRED');
      assert.equal(d.application.final_decision, 'APPROVED');
    } finally {
      Date.now = now;
    }
  });
  await test('分页 next_cursor、不重复、状态筛选', async() => {
    await login('demo_a');
    const all = await callApi('applications.list');
    let result = [],
      cursor;
    do {
      const r = await callApi('applications.list', {
        limit: 2,
        ...(cursor ? {
          cursor
        } : {})
      });
      result.push(...r.items);
      cursor = r.next_cursor;
    } while (cursor);
    assert.equal(result.length, all.items.length);
    assert.equal(new Set(result.map(x => x.application_id)).size, result.length);
    assert.ok((await callApi('applications.list', {
      status: 'REJECTED'
    })).items.every(x => x.status === 'REJECTED'));
  });
  await test('图片权限及孤立文件不可访问', async() => {
    await login('demo_a');
    const f = mock.registerFile('/local/test.jpg');
    await login('demo_d');
    await fail(() => callApi('support.getFileUrls', {
      file_ids: [f.file_id]
    }), 'ACCESS_DENIED');
    await login('demo_a');
    assert.equal((await callApi('support.getFileUrls', {
      file_ids: [f.file_id]
    })).items[0].url, '/local/test.jpg');
  });
  await test('真实 transport 结构、统一网络错误、无自动重试', async() => {
    config.USE_MOCK = false;
    config.CLOUD_ENV = 'test';
    let called = 0;
    wx.cloud = {
      init: () => {},
      callFunction: async x => {
        called++;
        assert.equal(x.name, 'api');
        assert.equal(x.data.action, 'auth.login');
        assert.ok(x.data.params.idempotency_key);
        return {
          result: {
            code: 'OK',
            data: {
              user: {}
            },
            request_id: 'req',
            retryable: false
          }
        };
      }
    };
    await write('auth.login');
    assert.equal(called, 1);
    wx.cloud.callFunction = async() => {
      called++;
      throw {
        errMsg: 'timeout'
      };
    };
    await fail(() => write('auth.login'), 'TIMEOUT');
    assert.equal(called, 2);
    config.USE_MOCK = true;
  });
  await test('未知结果保留原键原参、重复点击保护、参数修改新键', async() => {
    const op = new Operation();
    let key;
    await fail(() => op.run('x', {
      n: 1
    }, async(p, o) => {
      key = o.writeContext.key;
      throw {
        code: 'TIMEOUT'
      };
    }), 'TIMEOUT');
    await fail(() => op.run('x', {
      n: 2
    }, async() => {}), 'VALIDATION_FAILED');
    await op.run('x', {
      n: 1
    }, async(p, o) => {
      assert.equal(o.writeContext.key, key);
      assert.deepEqual(p, {
        n: 1
      });
    });
    await op.run('x', {
      n: 2
    }, async(p, o) => assert.notEqual(o.writeContext.key, key));
    let release;
    const pending = op.run('x', {
      n: 3
    }, () => new Promise(r => {
      release = r;
    }));
    await fail(() => op.run('x', {
      n: 3
    }, async() => {}), 'VALIDATION_FAILED');
    release();
    await pending;
  });
  await test('页面版本冲突刷新且不自动重发、loading finally', async() => {
    await login('demo_a');
    const a = await write('applications.create', fresh());
    const p = loadPage('detail');
    p.onLoad({
      application_id: a.application_id
    });
    p.setData({
      user: session.get(),
      writable: true
    });
    await p.refresh();
    await p.write('applications.withdraw', {
      application_id: a.application_id,
      expected_version: 99
    }, (q, o) => callApi('applications.withdraw', q, o));
    assert.equal(p.data.busy, false);
    assert.equal(p.data.loading, false);
    assert.equal(p.data.application.status, 'PENDING');
    assert.equal(p.op.pending, null);
  });
  await test('上传失败阻止提交，成功图片严格校验', async() => {
    const files = require(root + '/utils/files');
    wx.getFileInfo = o => o.success({
      size: 11 * 1024 * 1024
    });
    await fail(() => files.uploadImage('/test'), 'VALIDATION_FAILED');
    wx.getFileInfo = o => o.success({
      size: 100000
    });
    wx.getImageInfo = o => o.success({
      width: 640,
      height: 480
    });
    wx.compressImage = o => o.success({
      tempFilePath: '/compressed'
    });
    assert.ok((await files.uploadImage('/test')).file_id);
    wx.getImageInfo = o => o.success({
      width: 2000,
      height: 2000
    });
    await fail(() => files.uploadImage('/test'), 'VALIDATION_FAILED');
    const p = loadPage('create');
    p.onLoad({});
    p.setData({
      images: [{
        file_id: ''
      }],
      description: 'x',
      price: '10'
    });
    let submitted = false;
    p.write = () => {
      submitted = true;
    };
    p.submit();
    assert.equal(submitted, false);
  });

  await test('LIMITED 只读、BANNED 仅登录状态、Mock 写失败回滚', async() => {
    let saved;
    const original = wx.setStorageSync;
    wx.setStorageSync = (k, x) => {
      if (k === 'a_offline_demo_v2') saved = x;
    };
    await login('demo_a');
    const actor = saved.users.find(x => x.user_id === 'demo_a');
    actor.account_status = 'LIMITED';
    await login('demo_a');
    assert.equal(session.get().account_status, 'LIMITED');
    assert.ok((await callApi('applications.list')).items);
    await fail(() => write('applications.create', fresh()), 'ACCOUNT_RESTRICTED');
    // Failed calls restore a snapshot; obtain the current state reference again.
    await login('demo_a');
    saved.users.find(x => x.user_id === 'demo_a').account_status = 'BANNED';
    await login('demo_a');
    assert.equal(session.get().account_status, 'BANNED');
    await fail(() => callApi('applications.list'), 'ACCOUNT_RESTRICTED');
    await login('demo_a');
    saved.users.find(x => x.user_id === 'demo_a').account_status = 'NORMAL';
    await login('demo_a');
    const old = session.get().nickname;
    await fail(() => write('auth.profile', {
      nickname: '不应保存',
      avatar_file_id: 'missing'
    }), 'VALIDATION_FAILED');
    await login('demo_a');
    assert.equal(session.get().nickname, old);
    wx.setStorageSync = original;
  });
  await test('未知请求跨页面重建仍保留参数和键', async() => {
    const store = {};
    const get = wx.getStorageSync,
      set = wx.setStorageSync;
    wx.getStorageSync = k => store[k];
    wx.setStorageSync = (k, x) => {
      store[k] = JSON.parse(JSON.stringify(x));
    };
    try {
      const op = new Operation('test-user|create');
      await fail(() => op.run('applications.create', fresh(), async() => {
        throw {
          code: 'TIMEOUT'
        };
      }), 'TIMEOUT');
      const key = op.pending.context.key;
      const restored = new Operation('test-user|create');
      await restored.run('applications.create', fresh(), async(p, o) => {
        assert.equal(o.writeContext.key, key);
        assert.deepEqual(p, fresh());
      });
      assert.equal(store['a_pending:test-user|create'], null);
    } finally {
      wx.getStorageSync = get;
      wx.setStorageSync = set;
    }
  });
  console.log('\n' + count + ' test groups passed. 微信编译与真机渲染需另行验证。');
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
