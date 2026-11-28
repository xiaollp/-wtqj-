const {
  callApi
} = require('../utils/api');
exports.getFileUrls = (params = {}, options = {}) => callApi('support.getFileUrls', params, options);
