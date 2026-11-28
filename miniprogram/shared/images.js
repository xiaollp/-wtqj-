const files = require('../utils/files');
module.exports = {
  MAX_COUNT: 9,
  uploadImage: async path => (await files.uploadImage(path)).file_id,
  previewFiles: files.previewFiles
};
