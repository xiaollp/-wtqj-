const Operation = require('../utils/operation');
const {
  errorMessage
} = require('./api');

function forgetWrite(page, action) {
  const op = page.writeAttempts && page.writeAttempts[action];
  if (op && !(op.pending && op.pending.unknown)) delete page.writeAttempts[action];
}
async function runWrite(page, action, service, params, onSuccess, onFailure) {
  if (page.data.saving) return;
  const attempts = page.writeAttempts || (page.writeAttempts = {});
  const op = attempts[action] || (attempts[action] = new Operation());
  page.setData({
    saving: true,
    writeError: '',
    requestId: ''
  });
  try {
    const r = await op.run(action, params, (p, o) => service(p, {
      idempotency_key: o.writeContext.key
    }));
    delete attempts[action];
    if (onSuccess) await onSuccess(r);
  } catch (e) {
    page.setData({
      writeError: errorMessage(e),
      requestId: e.request_id || ''
    });
    if (onFailure) await onFailure(e);
  } finally {
    page.setData({
      saving: false
    });
  }
}
module.exports = {
  runWrite,
  forgetWrite
};
