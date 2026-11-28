const groups = require('../../services/groups');
Page({
  data: {
    mock: groups.isMock,
    loading: false,
    items: [],
    error: ''
  },
  onLoad(q) {
    this.applicationId = q.application_id;
    this.setData({
      created: q.created === '1'
    });
  },
  onShow() {
    this.load();
  },
  async load() {
    if (this.data.loading) return;
    this.setData({
      loading: true,
      error: ''
    });
    try {
      let items = [],
        cursor;
      do {
        const r = await groups.listGroups({
          limit: 50,
          ...(cursor ? {
            cursor
          } : {})
        });
        items.push(...r.items);
        cursor = r.next_cursor;
      } while (cursor);
      this.setData({
        items
      });
    } catch (e) {
      this.setData({
        error: e.message
      });
    } finally {
      this.setData({
        loading: false
      });
    }
  },
  select(e) {
    wx.navigateTo({
      url: '/pages/groups/submit?group_id=' + encodeURIComponent(e.currentTarget.dataset.id) +
        '&application_id=' + encodeURIComponent(this.applicationId)
    });
  }
});
