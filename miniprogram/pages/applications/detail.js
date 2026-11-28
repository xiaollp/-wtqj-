Page({
  onLoad(q) {
    wx.redirectTo({
      url: '/pages/detail/index?application_id=' + encodeURIComponent(q.application_id || '')
    });
  }
});
