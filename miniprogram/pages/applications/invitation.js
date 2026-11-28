Page({
  onLoad(q) {
    wx.redirectTo({
      url: '/pages/accept/index?card_id=' + encodeURIComponent(q.card_id || '')
    });
  }
});
