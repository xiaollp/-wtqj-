// 只探测微信临时凭证能力。code 不返回、不保存、不打印，也不作为业务身份。
function probe() {
  return new Promise(resolve => {
    if (typeof wx.login !== 'function') return resolve({ok: false, message: '当前环境不支持微信登录凭证，仍可离线体验'});
    let finished = false;
    const done = result => { if (!finished) { finished = true; clearTimeout(timer); resolve(result); } };
    const timer = setTimeout(() => done({ok: false, message: '微信凭证获取超时，仍可离线体验'}), 5500);
    try {
      wx.login({timeout: 5000,
        success: r => done({ok: !!r.code, message: r.code ? '已获取临时凭证；未验证云端身份' : '未获取微信凭证，仍可离线体验'}),
        fail: () => done({ok: false, message: '微信凭证暂不可用，仍可离线体验'})
      });
    } catch (e) { done({ok: false, message: '微信凭证暂不可用，仍可离线体验'}); }
  });
}
module.exports = {probe};
