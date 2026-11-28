const config = require('../config/runtime');
const {
  error
} = require('./errors');
const {
  createWriteContext
} = require('./api');
const support = require('../services/support');

function invoke(name, p) {
  return new Promise((resolve, reject) => wx[name](Object.assign({}, p, {
    success: resolve,
    fail: reject
  })));
}
async function uploadImage(filePath) {
  try {
    const size = await invoke('getFileInfo', {
      filePath
    });
    if (size.size > 10 * 1024 * 1024) throw error('VALIDATION_FAILED', '原图不能超过 10MB');
    const info = await invoke('getImageInfo', {
      src: filePath
    });
    let path = null;
    for (const scale of [1, 0.75, 0.5]) {
      const ratio = Math.min(1, 1280 / Math.max(info.width, info.height)) * scale;
      for (const quality of [80, 60, 40, 20]) {
        const out = await invoke('compressImage', {
          src: filePath,
          quality,
          compressedWidth: Math.max(1, Math.floor(info.width * ratio)),
          compressedHeight: Math.max(1, Math.floor(info.height * ratio))
        });
        const [meta, bytes] = await Promise.all([invoke('getImageInfo', {
          src: out.tempFilePath
        }), invoke('getFileInfo', {
          filePath: out.tempFilePath
        })]);
        if (meta.width > 0 && meta.height > 0 && Math.max(meta.width, meta.height) <= 1280 && bytes.size >
          0 &&
          bytes.size <= 200 * 1024) {
          path = out.tempFilePath;
          break;
        }
      }
      if (path) break;
    }
    if (!path) throw error('VALIDATION_FAILED', '图片无法压缩到 1280px / 200KB，请换一张图片');
    if (config.USE_MOCK) {
      const saved = await new Promise((resolve, reject) => wx.getFileSystemManager().saveFile({tempFilePath:path, success:resolve, fail:reject}));
      return require('../mock/api').registerFile(saved.savedFilePath);
    }
    await require('./session').ensure();
    require('./cloud').initCloud();
    if (!config.PRIVATE_UPLOAD_PREFIX) throw error('DEPENDENCY_UNAVAILABLE', '私有上传目录和归属规则待 D 配置');
    const out = await wx.cloud.uploadFile({
      cloudPath: config.PRIVATE_UPLOAD_PREFIX + '/' + createWriteContext().key + '.jpg',
      filePath: path
    });
    if (!out.fileID) throw error('INTERNAL_ERROR', '上传未返回文件 ID');
    return {
      file_id: out.fileID
    };
  } catch (e) {
    throw e.code ? e : error('DEPENDENCY_UNAVAILABLE', '图片处理或上传失败，请重试');
  }
}
async function previewFiles(file_ids, current) {
  if (!file_ids.length) return;
  const r = await support.getFileUrls({
    file_ids
  });
  const urls = r.items.filter(x => x.expires_at > Date.now()).map(x => x.url);
  if (urls.length !== file_ids.length) throw error('REQUEST_EXPIRED', '图片地址已过期，请重新预览');
  await invoke('previewImage', {
    urls,
    current: urls[Math.max(0, file_ids.indexOf(current))]
  });
}
module.exports = {
  uploadImage,
  previewFiles,
  invoke
};
