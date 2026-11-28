const {
  callApi
} = require('../utils/api');
exports.login = (params = {}, options = {}) => callApi('auth.login', params, options);
exports.profile = (params = {}, options = {}) => callApi('auth.profile', params, options);
