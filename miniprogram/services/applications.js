const {
  callApi
} = require('../utils/api');
exports.create = (params = {}, options = {}) => callApi('applications.create', params, options);
exports.list = (params = {}, options = {}) => callApi('applications.list', params, options);
exports.get = (params = {}, options = {}) => callApi('applications.get', params, options);
exports.share = (params = {}, options = {}) => callApi('applications.share', params, options);
exports.getInvitation = (params = {}, options = {}) => callApi('applications.getInvitation', params, options);
exports.acceptInvitation = (params = {}, options = {}) => callApi('applications.acceptInvitation', params,
  options);
exports.invitations = (params = {}, options = {}) => callApi('applications.invitations', params, options);
exports.withdraw = (params = {}, options = {}) => callApi('applications.withdraw', params, options);
exports.setValidity = (params = {}, options = {}) => callApi('applications.setValidity', params, options);

exports.listApplications = exports.list;
exports.getApplication = id => exports.get({
  application_id: id
});
exports.getFileUrls = file_ids => require('./support').getFileUrls({
  file_ids
});
