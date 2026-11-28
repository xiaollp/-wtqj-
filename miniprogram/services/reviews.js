const {
  callApi
} = require('../utils/api');
exports.start = (params = {}, options = {}) => callApi('reviews.start', params, options);
exports.progress = (params = {}, options = {}) => callApi('reviews.progress', params, options);
