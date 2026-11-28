const {
  define,
  decorate,
  allFriends
} = require('../../utils/page');
const routes = require('../../utils/routes');
const session = require('../../utils/session');
const {
  showError
} = require('../../utils/errors');
const v = require('../../utils/validation');

const applications = require('../../services/applications');
const files = require('../../utils/files');
const config = require('../../config/runtime');
define({
  data: {
    description: '',
    price: '',
    tags: v.tags,
    tagIndex: 0,
    hours: [12, 24, 72],
    hourIndex: 1,
    modes: ['NORMAL', 'JOINT', 'GROUP'],
    modeLabels: ['普通申请 · 邀请好友审批', '多人会审 · 提交时确定审批人', '小组申请 · 创建后选择小组'],
    ruleLabels: ['收齐意见后通过', '任一拒绝即结束'],
    modeIndex: 0,
    rules: ['ALL_APPROVE', 'ONE_VETO'],
    ruleIndex: 0,
    friends: [],
    selectedIds: [],
    images: [],
    uploading: false
  },
  refresh() {
    this.read(async () => this.setData({
      friends: await allFriends(this.data.selectedIds)
    }));
  },
  selectPeople(e) {
    if (!this.data.unknown) this.setData({
      selectedIds: e.detail.ids || e.detail.value
    });
  },
  async images() {
    if (this.data.uploading) return;
    this.setData({
      uploading: true
    });
    try {
      const count = 9 - this.data.images.length;
      v.check(count > 0, '最多 9 张图片');
      const r = await files.invoke('chooseMedia', {
        count,
        mediaType: ['image'],
        sizeType: ['original']
      });
      for (const file of r.tempFiles) {
        const index = this.data.images.length;
        this.setData({
          images: this.data.images.concat([{
            path: file.tempFilePath,
            status: '正在压缩并上传',
            file_id: ''
          }])
        });
        try {
          const uploaded = await files.uploadImage(file.tempFilePath);
          this.setData({
            ['images[' + index + '].file_id']: uploaded.file_id,
            ['images[' + index + '].status']: '已上传'
          });
        } catch (e) {
          this.setData({
            ['images[' + index + '].status']: '上传失败，可重试',
            ['images[' + index + '].failed']: true
          });
          throw e;
        }
      }
    } catch (e) {
      if (!/cancel/.test(e.errMsg || '')) showError(e);
    } finally {
      this.setData({
        uploading: false
      });
    }
  },
  remove(e) {
    if (this.data.unknown || this.data.uploading) return;
    this.setData({
      images: this.data.images.filter((x, i) => i !== Number(e.currentTarget.dataset.index))
    });
  },
  async retryImage(e) {
    if (this.data.uploading || this.data.unknown || !this.data.writable) return;
    const index = Number(e.currentTarget.dataset.index);
    const file = this.data.images[index];
    if (!file || file.file_id) return;
    this.setData({
      uploading: true,
      ['images[' + index + '].status']: '正在压缩并上传'
    });
    try {
      const uploaded = await files.uploadImage(file.path);
      this.setData({
        ['images[' + index + '].file_id']: uploaded.file_id,
        ['images[' + index + '].status']: '已上传',
        ['images[' + index + '].failed']: false
      });
    } catch (error) {
      this.setData({
        ['images[' + index + '].status']: '上传失败，可重试'
      });
      showError(error);
    } finally {
      this.setData({
        uploading: false
      });
    }
  },
  afterWrite(r) {
    routes.go(this.data.modes[this.data.modeIndex] === 'GROUP' ? 'groupSelect' : 'detail', {
      application_id: r.application_id,
      created: '1'
    });
  },
  submit() {
    try {
      v.check(!this.data.uploading && this.data.images.every(x => x.file_id), '请等待上传完成，重试或移除失败图片');
      const d = this.data;
      const p = {
        description: d.description,
        price_cent: v.cents(d.price),
        tag: d.tags[d.tagIndex],
        image_ids: d.images.map(x => x.file_id),
        approval_hours: d.hours[d.hourIndex],
        mode: d.modes[d.modeIndex]
      };
      if (p.mode === 'JOINT') {
        p.approver_ids = d.selectedIds;
        p.review_rule = d.rules[d.ruleIndex];
      }
      if (p.mode === 'GROUP') p.mode = config.GROUP_CREATE_MODE;
      v.application(p);
      this.write('applications.create', p, applications.create, r => this.afterWrite(r));
    } catch (e) {
      this.setData({
        errorText: e.message
      });
      showError(e);
    }
  }
});
