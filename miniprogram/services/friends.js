const {
  callApi
} = require('../utils/api');
exports.createInvitation = (params = {}, options = {}) => callApi('friends.createInvitation', params, options);
exports.claimInvitation = (params = {}, options = {}) => callApi('friends.claimInvitation', params, options);
exports.confirmInvitation = (params = {}, options = {}) => callApi('friends.confirmInvitation', params,
  options);
exports.list = (params = {}, options = {}) => callApi('friends.list', params, options);
exports.invitations = (params = {}, options = {}) => callApi('friends.invitations', params, options);

exports.listFriends = exports.list;
