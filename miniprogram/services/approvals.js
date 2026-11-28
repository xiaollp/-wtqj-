const {
  callApi
} = require('../utils/api');
exports.submit = (params = {}, options = {}) => callApi('approvals.submit', params, options);
exports.progress = (params = {}, options = {}) => callApi('approvals.progress', params, options);
exports.history = (params = {}, options = {}) => callApi('approvals.history', params, options);

exports.todos = (params = {}) => require('../utils/api').callApi('approvals.todos', params);
