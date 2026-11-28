const {
  error
} = require('./errors');
const tags = ['数码', '服饰', '零食', '游戏', '日用品'];

function check(ok, message) {
  if (!ok) throw error('VALIDATION_FAILED', message);
}

function cents(text) {
  check(/^(0|[1-9]\d*)(\.\d{1,2})?$/.test(String(text)), '金额须为正数，最多两位小数');
  const [a, b = ''] = String(text).split('.');
  const n = Number(a) * 100 + Number((b + '00').slice(0, 2));
  check(Number.isSafeInteger(n) && n > 0, '金额超出范围或为零');
  return n;
}

function people(ids, min, max) {
  check(Array.isArray(ids) && ids.length >= min && ids.length <= max && new Set(ids).size === ids.length,
    '请选择 ' + min + '～' + max + ' 位不同的已确认好友');
}

function application(p) {
  check(typeof p.description === 'string' && p.description.trim().length > 0 && p.description.trim().length <=
    1000, '描述需为 1～1000 字符');
  check(Number.isSafeInteger(p.price_cent) && p.price_cent > 0, '金额须为正整数分');
  check(tags.includes(p.tag), '请选择有效标签');
  check([12, 24, 72].includes(p.approval_hours), '请选择有效时效');
  check(Array.isArray(p.image_ids) && p.image_ids.length <= 9 && p.image_ids.every(x => typeof x === 'string' &&
    x.length > 0), '图片未上传完成');
  check(['NORMAL', 'JOINT', 'GROUP'].includes(p.mode), '模式无效');
  if (p.mode === 'JOINT') {
    people(p.approver_ids, 2, 3);
    check(['ALL_APPROVE', 'ONE_VETO'].includes(p.review_rule), '请选择会审规则');
  }
  return Object.assign({}, p, {
    description: p.description.trim()
  });
}

function opinion(p) {
  check(['APPROVE', 'REJECT'].includes(p.decision), '请选择审批意见');
  if (p.decision === 'REJECT') check(typeof p.comment === 'string' && p.comment.trim().length > 0 && p.comment
    .trim().length <= 500, '拒绝理由需为 1～500 字符');
  else check(!p.comment, '同意不应附带拒绝理由');
  return p;
}
module.exports = {
  check,
  cents,
  people,
  application,
  opinion,
  tags
};
