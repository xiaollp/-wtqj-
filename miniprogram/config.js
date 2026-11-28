const r = require('./config/runtime');
module.exports = {
  get cloudEnv() {
    return r.CLOUD_ENV;
  },
  get groupsMock() {
    return r.USE_MOCK;
  },
  get commentsMock() {
    return r.USE_MOCK;
  },
  get statisticsMock() {
    return r.USE_MOCK;
  },
  get notificationsMock() {
    return r.USE_MOCK;
  },
  get artifactsMock() {
    return r.USE_MOCK;
  },
  notificationTemplateIds: {
    RESULT: '',
    GROUP_TODO: ''
  },
  largePurchaseCent: 100000
};
