// 仅本地演示，绝不访问云数据库。模拟身份只在此模块切换，不进入 API 参数。
const {
  error
} = require('../utils/errors');
const v = require('../utils/validation');
const {
  writes,
  createWriteContext
} = require('../utils/api');
const clone = x => JSON.parse(JSON.stringify(x));
let state;
const STORAGE_KEY = 'a_offline_demo_v2';

function seed() {
  const localId = uid('local_demo');
  return {
    schema: 2,
    actor: localId,
    primary_actor: localId,
    session_active: false,
    users: [{
      user_id: localId,
      nickname: null,
      avatar_file_id: null,
      account_status: 'NORMAL',
      created_at: Date.now(),
      updated_at: Date.now()
    }],
    friends: [],
    invitations: [],
    cards: [],
    apps: [],
    memo: {},
    files: {}
  };
}

function init() {
  if (!state) {
    try {
      state = wx.getStorageSync(STORAGE_KEY);
    } catch (e) {}
    if (!state || state.schema !== 2 || !Array.isArray(state.users)) state = seed();
  }
  return state;
}

function persist() {
  if (typeof wx !== 'undefined' && wx.setStorageSync) wx.setStorageSync(STORAGE_KEY, state);
}

function uid(prefix) {
  return prefix + '_' + createWriteContext().key;
}

function me() {
  return init().users.find(u => u.user_id === state.actor);
}

function brief(id) {
  const u = state.users.find(u => u.user_id === id);
  return u ? {
    user_id: u.user_id,
    nickname: u.nickname,
    avatar_file_id: u.avatar_file_id
  } : null;
}

function friend(id) {
  return state.friends.some(pair => pair.includes(state.actor) && pair.includes(id)) && id !== state.actor;
}

function page(items, p) {
  const start = p.cursor ? Number(p.cursor) : 0,
    limit = p.limit || 20;
  v.check(Number.isInteger(start) && start >= 0, '游标无效');
  return {
    items: clone(items.slice(start, start + limit)),
    next_cursor: start + limit < items.length ? String(start + limit) : null
  };
}

function inviteView(i) {
  return {
    invitation_id: i.invitation_id,
    kind: i.kind,
    status: i.status,
    inviter: brief(i.inviter),
    invitee: brief(i.invitee),
    expires_at: i.expires_at,
    application_id: i.application_id || null,
    group_id: i.group_id || null
  };
}

function expire(a) {
  if ((a.status === 'PENDING' && a.approval_deadline <= Date.now()) || (a.status === 'APPROVED' && a.consume_expires_at &&
      a.consume_expires_at <= Date.now())) {
    a.expire_reason = a.status === 'PENDING' ? 'APPROVAL_TIMEOUT' : 'CONSUME_TIMEOUT';
    a.status = 'EXPIRED';
    a.expired_at = Date.now();
    a.version++;
  }
}

function app(id) {
  const a = state.apps.find(x => x.application_id === id);
  if (!a) throw error('ACCESS_DENIED');
  expire(a);
  return a;
}

function visible(a) {
  return a.owner.user_id === state.actor || a.participants.some(x => x.user.user_id === state.actor && x.qualification_status !==
    'REVOKED');
}

function access(a) {
  if (!visible(a)) throw error('ACCESS_DENIED');
}

function pending(a) {
  if (a.status !== 'PENDING') throw error('APPLICATION_CLOSED');
}

function version(a, p) {
  if (p.expected_version !== a.version) throw error('STATE_CONFLICT', null, {
    data: {
      current_version: a.version,
      current_status: a.status
    }
  });
}

function owner(a) {
  if (a.owner.user_id !== state.actor) throw error('ACCESS_DENIED');
}

function participants(ids, source) {
  v.people(ids, 2, 3);
  v.check(ids.every(friend), '必须选择已确认好友');
  return ids.map(id => ({
    user: brief(id),
    source_type: source,
    qualification_status: 'ACTIVE',
    decision: 'PENDING',
    opinion: null
  }));
}

function progress(a) {
  return {
    approved_count: a.participants.filter(x => x.decision === 'APPROVE').length,
    rejected_count: a.participants.filter(x => x.decision === 'REJECT').length,
    pending_count: a.participants.filter(x => x.decision === 'PENDING').length,
    participants: clone(a.participants),
    application_status: a.status,
    version: a.version
  };
}

function summary(a) {
  const {
    application_id,
    description,
    tag,
    price_cent,
    status,
    mode,
    version,
    created_at,
    approval_deadline
  } = a;
  return {
    application_id,
    description,
    tag,
    price_cent,
    status,
    mode,
    version,
    created_at,
    approval_deadline
  };
}

function detail(a) {
  const own = a.owner.user_id === state.actor,
    normal = me().account_status === 'NORMAL',
    open = a.status === 'PENDING';
  const mine = a.participants.find(x => x.user.user_id === state.actor);
  const out = clone(a);
  delete out.participants;
  out.permissions = {
    can_view: true,
    can_approve: normal && open && !own && !!mine && mine.qualification_status === 'ACTIVE' && mine.decision ===
      'PENDING',
    can_withdraw: normal && own && open,
    can_set_validity: normal && own && a.status === 'APPROVED',
    can_start_review: normal && own && open && a.mode === 'NORMAL' && !a.participants.some(x => x.opinion)
  };
  return out;
}

function groupView(g) {
  const out = clone(g);
  delete out.member_ids;
  return out;
}

function getGroup(id) {
  const g = (state.groups || []).find(g => g.group_id === id);
  if (!g || !g.member_ids.includes(state.actor)) throw error('ACCESS_DENIED');
  return g;
}

function handle(action, p) {
  const u = me();
  if (!state.session_active || !u) throw error('AUTH_REQUIRED', '请先进入小程序，建立本地体验会话');
  if (action === 'auth.login') return {
    user: clone(u)
  };
  if (u.account_status === 'BANNED' || (u.account_status === 'LIMITED' && writes.has(action))) throw error(
    'ACCOUNT_RESTRICTED');
  switch (action) {
    case 'approvals.todos':
      state.apps.forEach(expire);
      return page(state.apps.filter(a => a.status === 'PENDING' && a.participants.some(x => x.user.user_id ===
        state.actor && x.qualification_status === 'ACTIVE' && x.decision === 'PENDING')).map(summary), p);
    case 'groups.create':
      {
        state.groups = state.groups || [];v.check(typeof p.name === 'string' && p.name.trim().length > 0 && p
          .name.trim().length <= 64, '名称需为 1～64 字符');
        v.check(!state.groups.some(g => g.name === p.name.trim()), '小组名称已存在');
        const g = {
          group_id: uid('group'),
          name: p.name.trim(),
          creator_id: state.actor,
          member_ids: [state.actor],
          member_count: 1,
          created_at: Date.now()
        };state.groups.push(g);
        return {
          group: groupView(g),
          members: [brief(state.actor)]
        };
      }
    case 'groups.list':
      return page((state.groups || []).filter(g => g.member_ids.includes(state.actor)).map(groupView), p);
    case 'groups.get':
      {
        const g = getGroup(p.group_id);
        return {
          group: groupView(g),
          members: g.member_ids.map(brief)
        };
      }
    case 'groups.invite':
      {
        const g = getGroup(p.group_id);v.check(friend(p.invitee_id), '只能邀请已确认好友');
        if (g.member_ids.includes(p.invitee_id)) return {
          invitation_id: null,
          status: 'ACCEPTED',
          expires_at: null,
          joined: true,
          share_path: null
        };
        const i = {
          invitation_id: uid('gi'),
          kind: 'GROUP',
          inviter: state.actor,
          invitee: p.invitee_id,
          group_id: g.group_id,
          status: 'PENDING',
          expires_at: Date.now() + 86400000
        };state.invitations.push(i);
        return {
          invitation_id: i.invitation_id,
          status: i.status,
          expires_at: i.expires_at,
          joined: false,
          share_path: '/pages/groups/invitation?invitation_id=' + i.invitation_id
        };
      }
    case 'groups.invitations':
      return page(state.invitations.filter(i => i.kind === 'GROUP' && (p.direction === 'SENT' ? i.inviter ===
        state.actor : i.invitee === state.actor)).map(inviteView), p);
    case 'groups.getInvitation':
      {
        const i = state.invitations.find(i => i.invitation_id === p.invitation_id && i.kind === 'GROUP');
        if (!i || ![i.inviter, i.invitee].includes(state.actor)) throw error('INVITATION_INVALID');
        const g = (state.groups || []).find(g => g.group_id === i.group_id);
        return {
          invitation: inviteView(i),
          group_name: g.name,
          can_accept: i.invitee === state.actor && i.status === 'PENDING' && i.expires_at > Date.now()
        };
      }
    case 'groups.acceptInvitation':
      {
        const i = state.invitations.find(i => i.invitation_id === p.invitation_id && i.kind === 'GROUP');
        if (!i || i.invitee !== state.actor || i.expires_at <= Date.now()) throw error('INVITATION_INVALID');
        const g = (state.groups || []).find(g => g.group_id === i.group_id);
        if (!g.member_ids.includes(state.actor)) {
          v.check(g.member_ids.length < 21, '小组已满');
          g.member_ids.push(state.actor);
          g.member_count = g.member_ids.length;
        }
        i.status = 'ACCEPTED';
        return {
          invitation_id: i.invitation_id,
          status: i.status,
          expires_at: i.expires_at,
          joined: true,
          group_id: g.group_id
        };
      }
    case 'groups.submitApplication':
      {
        const g = getGroup(p.group_id),
          a = app(p.application_id);owner(a);pending(a);version(a, p);
        v.check(a.mode === 'NORMAL' && !a.group_id && !a.participants.length && !state.invitations.some(i =>
          i.application_id === a.application_id), '仅未分享且无参与人的普通申请可提交小组');
        const ids = g.member_ids.filter(id => id !== state.actor);v.check(ids.length >= 1 && ids.length <= 20,
          '至少需要一位其他小组成员');
        a.participants = ids.map(id => ({
          user: brief(id),
          source_type: 'GROUP',
          qualification_status: 'ACTIVE',
          decision: 'PENDING',
          opinion: null
        }));a.group_id = g.group_id;a.mode = 'GROUP';a.review_rule = 'ALL_APPROVE';a.version++;
        return {
          link_id: uid('link'),
          application_id: a.application_id,
          group_id: g.group_id,
          todo_created: true,
          participant_count: ids.length,
          version: a.version
        };
      }
    case 'groups.todos':
      {
        getGroup(p.group_id);state.apps.forEach(expire);
        return page(state.apps.filter(a => a.group_id === p.group_id && a.status === 'PENDING' && a.participants
          .some(x => x.user.user_id === state.actor && x.decision === 'PENDING')).map(a => ({
          application: summary(a),
          my_decision: 'PENDING',
          can_approve: me().account_status === 'NORMAL'
        })), p);
      }
    case 'auth.profile':
      v.check(p.nickname !== undefined || p.avatar_file_id, '至少修改一项资料');
      if (p.nickname !== undefined) {
        v.check(p.nickname.trim().length > 0 && p.nickname.trim().length <= 64, '昵称需为 1～64 字符');
        u.nickname = p.nickname.trim();
      }
      if (p.avatar_file_id) {
        v.check(state.files[p.avatar_file_id] && state.files[p.avatar_file_id].owner === state.actor,
          '头像必须由本人上传');
        u.avatar_file_id = p.avatar_file_id;
      }
      u.updated_at = Date.now();
      // 查询中的展示资料与当前资料一致，不保留创建时的旧昵称。
      state.apps.forEach(a => {
        if (a.owner.user_id === u.user_id) a.owner = brief(u.user_id);
        a.participants.forEach(p => { if (p.user.user_id === u.user_id) p.user = brief(u.user_id); });
      });
      return {
        user: clone(u)
      };
    case 'friends.createInvitation':
      {
        const i = {
          invitation_id: uid('fi'),
          kind: 'FRIEND',
          inviter: state.actor,
          invitee: null,
          status: 'CREATED',
          token: uid('token'),
          expires_at: Date.now() + 86400000
        };state.invitations.push(i);
        return {
          invitation_id: i.invitation_id,
          share_path: '/pages/friend-accept/index?token=' + i.token,
          expires_at: i.expires_at
        };
      }
    case 'friends.claimInvitation':
      {
        const i = state.invitations.find(x => x.token === p.token && x.kind === 'FRIEND');
        if (!i || i.expires_at <= Date.now() || i.inviter === state.actor || !['CREATED', 'CLAIMED'].includes(
            i.status) || (i.invitee && i.invitee !== state.actor)) throw error('INVITATION_INVALID');i.invitee =
        state.actor;i.status = 'CLAIMED';
        return {
          invitation: inviteView(i)
        };
      }
    case 'friends.confirmInvitation':
      {
        const i = state.invitations.find(x => x.invitation_id === p.invitation_id && x.kind === 'FRIEND');
        if (!i || i.inviter !== state.actor || i.status !== 'CLAIMED' || i.expires_at <= Date.now()) throw error(
          'INVITATION_INVALID');v.check(['ACCEPT', 'REJECT'].includes(p.decision), '确认决定无效');i.status = p.decision ===
        'ACCEPT' ? 'CONFIRMED' : 'REJECTED';
        if (p.decision === 'ACCEPT' && !friend(i.invitee)) state.friends.push([state.actor, i.invitee]);
        return {
          invitation_id: i.invitation_id,
          status: i.status,
          friend: p.decision === 'ACCEPT' ? brief(i.invitee) : null
        };
      }
    case 'friends.list':
      return page(state.users.filter(x => friend(x.user_id)).map(x => brief(x.user_id)), p);
    case 'friends.invitations':
    case 'applications.invitations':
      {
        v.check(['SENT', 'RECEIVED'].includes(p.direction), '邀请方向无效');
        const kind = action.startsWith('friends') ? 'FRIEND' : 'APPROVAL';
        state.invitations.forEach(i => {
          if (i.expires_at <= Date.now() && ['CREATED', 'CLAIMED', 'PENDING'].includes(i.status)) i.status =
            'EXPIRED';
          if (i.kind === 'APPROVAL' && app(i.application_id).status !== 'PENDING' && i.status === 'PENDING')
            i.status = 'CLOSED';
        });
        return page(state.invitations.filter(i => i.kind === kind && (p.direction === 'SENT' ? i.inviter ===
          state.actor : i.invitee === state.actor) && (!p.status || p.status === i.status)).map(
          inviteView).reverse(), p);
      }
    case 'applications.create':
      {
        const q = v.application(Object.assign({
          image_ids: [],
          approval_hours: 24,
          mode: 'NORMAL'
        }, p));
        v.check(q.image_ids.every(id => state.files[id] && state.files[id].owner === state.actor), '图片归属无效');
        const roster = q.mode === 'JOINT' ? participants(q.approver_ids, 'JOINT') : [];
        const a = Object.assign(summary({}), {
          application_id: uid('app'),
          description: q.description,
          tag: q.tag,
          price_cent: q.price_cent,
          mode: q.mode,
          status: 'PENDING',
          version: 1,
          created_at: Date.now(),
          approval_deadline: Date.now() + q.approval_hours * 3600000,
          owner: brief(state.actor),
          image_ids: q.image_ids,
          review_rule: q.mode === 'JOINT' ? q.review_rule : null,
          consume_expires_at: null,
          final_decision: null,
          closed_at: null,
          expired_at: null,
          expire_reason: null,
          participants: roster
        });state.apps.push(a);
        return {
          application_id: a.application_id,
          status: a.status,
          version: 1,
          approval_deadline: a.approval_deadline,
          share_info: null
        };
      }
    case 'applications.list':
      state.apps.forEach(expire);
      return page(state.apps.filter(a => a.owner.user_id === state.actor && (!p.status || a.status === p.status))
        .map(summary).reverse(), p);
    case 'applications.get':
      {
        const a = app(p.application_id);access(a);
        return {
          application: detail(a),
          progress: progress(a)
        };
      }
    case 'applications.share':
      {
        const a = app(p.application_id);owner(a);pending(a);version(a, p);v.check(a.mode === 'NORMAL',
          '仅普通申请支持定向分享');v.people(p.receiver_ids, 1, 10);v.check(p.receiver_ids.every(friend), '仅支持已确认好友');
        const card_id = uid('card'),
          expires_at = a.approval_deadline;
        const ids = p.receiver_ids.map(id => {
          let i = state.invitations.find(x => x.application_id === a.application_id && x.invitee === id &&
            ['PENDING', 'ACCEPTED'].includes(x.status));
          if (!i) {
            i = {
              invitation_id: uid('ai'),
              kind: 'APPROVAL',
              inviter: state.actor,
              invitee: id,
              status: 'PENDING',
              application_id: a.application_id,
              expires_at
            };
            state.invitations.push(i);
          }
          return i.invitation_id;
        });state.cards.push({
          card_id,
          ids
        });a.version++;
        return {
          card_id,
          share_path: '/pages/accept/index?card_id=' + card_id,
          expires_at,
          receiver_status: ids.map(id => {
            const i = state.invitations.find(x => x.invitation_id === id);
            return {
              user_id: i.invitee,
              invitation_id: id,
              status: i.status
            };
          }),
          version: a.version
        };
      }
    case 'applications.getInvitation':
      {
        const c = state.cards.find(x => x.card_id === p.card_id);
        if (!c) throw error('INVITATION_INVALID');
        const i = state.invitations.find(x => c.ids.includes(x.invitation_id) && x.invitee === state.actor);
        return {
          card_id: c.card_id,
          invitation: i ? inviteView(i) : null,
          can_accept: !!i && i.status === 'PENDING' && i.expires_at > Date.now() && app(i.application_id).status ===
            'PENDING'
        };
      }
    case 'applications.acceptInvitation':
      {
        const i = state.invitations.find(x => x.invitation_id === p.invitation_id && x.kind === 'APPROVAL');
        if (!i || i.invitee !== state.actor || i.expires_at <= Date.now() || !['PENDING', 'ACCEPTED'].includes(
            i.status)) throw error('INVITATION_INVALID');
        const a = app(i.application_id);pending(a);
        if (i.status !== 'ACCEPTED') {
          i.status = 'ACCEPTED';
          if (!a.participants.some(x => x.user.user_id === state.actor)) a.participants.push({
            user: brief(state.actor),
            source_type: 'SHARE',
            qualification_status: 'ACTIVE',
            decision: 'PENDING',
            opinion: null
          });
          a.version++;
        }
        return {
          invitation_id: i.invitation_id,
          status: i.status,
          application_id: a.application_id,
          version: a.version
        };
      }
    case 'applications.withdraw':
      {
        const a = app(p.application_id);owner(a);pending(a);version(a, p);a.status = 'WITHDRAWN';a.closed_at =
        Date.now();a.version++;
        return {
          application_id: a.application_id,
          status: a.status,
          version: a.version
        };
      }
    case 'applications.setValidity':
      {
        const a = app(p.application_id);owner(a);version(a, p);
        if (a.status !== 'APPROVED') throw error('APPLICATION_CLOSED');v.check(Number.isSafeInteger(p.consume_expires_at) &&
          p.consume_expires_at > Date.now(), '有效期必须是未来时间');a.consume_expires_at = p.consume_expires_at;a.version++;
        return {
          application_id: a.application_id,
          status: a.status,
          consume_expires_at: a.consume_expires_at,
          version: a.version
        };
      }
    case 'reviews.start':
      {
        const a = app(p.application_id);owner(a);pending(a);version(a, p);v.check(a.mode === 'NORMAL' && !a.participants
          .some(x => x.opinion), '当前无法开启会审');
        const roster = participants(p.approver_ids, 'JOINT');v.check(['ALL_APPROVE', 'ONE_VETO'].includes(p.rule ||
          'ALL_APPROVE'), '规则无效');a.participants = roster;a.mode = 'JOINT';a.review_rule = p.rule ||
        'ALL_APPROVE';a.version++;state.invitations.filter(i => i.application_id === a.application_id && i.status ===
          'PENDING').forEach(i => i.status = 'CLOSED');
        return {
          application_id: a.application_id,
          rule: a.review_rule,
          approver_ids: p.approver_ids,
          status: a.status,
          version: a.version
        };
      }
    case 'approvals.progress':
    case 'reviews.progress':
      {
        const a = app(p.application_id);access(a);
        if (action === 'reviews.progress') v.check(a.mode === 'JOINT', '仅会审申请支持此查询');
        return progress(a);
      }
    case 'approvals.submit':
      {
        const a = app(p.application_id);access(a);
        if (a.owner.user_id === state.actor) throw error('ACCESS_DENIED');
        const member = a.participants.find(x => x.user.user_id === state.actor && x.qualification_status ===
          'ACTIVE');
        if (!member) throw error('ACCESS_DENIED');
        if (member.opinion) throw error('DUPLICATE_OPINION');pending(a);version(a, p);v.opinion(p);
        const opinion = {
          opinion_id: uid('op'),
          application_id: a.application_id,
          approver_id: state.actor,
          decision: p.decision,
          comment: p.decision === 'REJECT' ? p.comment.trim() : null,
          comment_visible: p.decision === 'REJECT',
          hidden_reason: null,
          created_at: Date.now()
        };member.opinion = opinion;member.decision = p.decision;
        const all = a.participants.every(x => x.decision !== 'PENDING'),
          reject = a.participants.some(x => x.decision === 'REJECT');
        // 仅 Mock 服务端模拟聚合；页面始终读取 application_status。
        if (a.mode === 'NORMAL' || all || (a.review_rule === 'ONE_VETO' && reject)) {
          a.status = reject ? 'REJECTED' : 'APPROVED';
          a.final_decision = a.status;
          a.closed_at = Date.now();
        }
        a.version++;
        return {
          opinion,
          application_status: a.status,
          progress: progress(a),
          version: a.version
        };
      }
    case 'approvals.history':
      return page(state.apps.flatMap(a => a.participants.filter(x => x.user.user_id === state.actor && x.opinion &&
          (!p.from_to || (x.opinion.created_at >= p.from_to[0] && x.opinion.created_at <= p.from_to[1])))
        .map(x => ({
          application: summary(a),
          opinion: x.opinion
        }))).reverse(), p);
    case 'support.getFileUrls':
      v.people(p.file_ids, 1, 9);
      return {
        items: p.file_ids.map(id => {
          const f = state.files[id];
          if (!f || !(f.owner === state.actor || state.apps.some(a => a.image_ids.includes(id) && visible(
              a)) || state.users.some(u => u.avatar_file_id === id && (u.user_id === state.actor ||
              friend(u.user_id))))) throw error('ACCESS_DENIED');
          return {
            file_id: id,
            url: f.path,
            expires_at: Date.now() + 300000
          };
        })
      };
    default:
      {
        const module = action.split('.')[0];
        if (['comments', 'statistics', 'notifications', 'artifacts'].includes(module)) return require(
          '../mocks/' + module).request(action, p);
        throw error('DEPENDENCY_UNAVAILABLE', '该接口尚未接入演示');
      }
  }
}
async function dispatch(action, p) {
  init();
  const before = clone(state);
  const request_id = uid('req');
  try {
    if (!state.session_active || !me()) throw error('AUTH_REQUIRED');
    const key = state.actor + '|' + action + '|' + p.idempotency_key,
      signature = JSON.stringify(p);
    const write = writes.has(action);
    if (write) {
      v.check(typeof p.idempotency_key === 'string' && p.idempotency_key.length <= 64, '缺少幂等键');
      const cached = state.memo[key];
      if (cached) {
        if (cached.signature !== signature) throw error('IDEMPOTENCY_CONFLICT');
        if (me().account_status === 'BANNED') throw error('ACCOUNT_RESTRICTED');
        return {
          code: 'OK',
          message: '模拟成功',
          request_id,
          data: clone(cached.data),
          retryable: false
        };
      }
    }
    let data = handle(action, p);
    if (data && typeof data.then === 'function') data = await data;
    if (write) state.memo[key] = {
      signature,
      data: clone(data)
    };
    persist();
    return {
      code: 'OK',
      message: '模拟成功',
      request_id,
      data: clone(data),
      retryable: false
    };
  } catch (e) {
    state = before;
    return {
      code: e.code || 'INTERNAL_ERROR',
      message: e.message || '模拟服务异常',
      request_id,
      data: e.data || null,
      retryable: !!e.retryable
    };
  }
}
module.exports = {
  dispatch,
  STORAGE_KEY,
  hasSession: () => !!init().session_active,
  beginSession() {
    init();
    const before = clone(state);
    state.actor = state.primary_actor;
    state.session_active = true;
    try { persist(); } catch (e) { state = before; throw error('DEPENDENCY_UNAVAILABLE', '无法保存本地会话，请检查设备存储后重试'); }
  },
  endSession() {
    init();
    const active = state.session_active;
    state.session_active = false;
    try { persist(); } catch (e) { state.session_active = active; throw error('DEPENDENCY_UNAVAILABLE', '无法退出，请检查设备存储后重试'); }
  },
  localProfile() {
    const data = init();
    const u = data.users.find(x => x.user_id === data.primary_actor);
    return { nickname: u.nickname || '', avatarPath: data.files[u.avatar_file_id]?.path || '' };
  },
  users: () => clone(init().users),
  switchUser(id) {
    if (typeof process === 'undefined' || !process.versions || !process.versions.node) throw error('ACCESS_DENIED', '测试身份仅供独立 Node 测试工具使用');
    init();
    v.check(state.users.some(x => x.user_id === id), '测试用户不存在');
    state.actor = id;
    state.session_active = true;
    persist();
  },
  registerFile(path) {
    init();
    const file_id = uid('mockfile');
    state.files[file_id] = {
      owner: state.actor,
      path
    };
    persist();
    return {
      file_id
    };
  },
  reset(testUsers) {
    if (typeof process === 'undefined' || !process.versions || !process.versions.node) throw error('ACCESS_DENIED', '重置仅供独立 Node 测试工具使用');
    state = seed();
    if (testUsers) {
      state.users = clone(testUsers);
      state.primary_actor = state.actor = state.users[0].user_id;
    }
    persist();
  }
};
