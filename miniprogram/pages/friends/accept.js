Page({
  onLoad(q) {
    wx.redirectTo({
      url: '/pages/friend-accept/index?token=' + encodeURIComponent(q.token || '')
    });
  }
});
