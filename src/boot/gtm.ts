import { createGtm } from '@gtm-support/vue-gtm';
import { boot } from 'quasar/wrappers';

export default boot(({ app, router }) => {
  const gtmString = process.env.QUASAR_GTM_ID || '';
  const gtmIds = gtmString
    .split(',')
    .map((id) => id.trim())
    .filter((id) => id);
  if (!gtmIds || gtmIds.length === 0) return;
  const gtm = createGtm({
    id: gtmIds, // Your GTM single container ID, array of container ids ['GTM-xxxxxx', 'GTM-yyyyyy'] or array of objects [{id: 'GTM-xxxxxx', queryParams: { gtm_auth: 'abc123', gtm_preview: 'env-4', gtm_cookies_win: 'x'}}, {id: 'GTM-yyyyyy', queryParams: {gtm_auth: 'abc234', gtm_preview: 'env-5', gtm_cookies_win: 'x'}}], // Your GTM single container ID or array of container ids ['GTM-xxxxxx', 'GTM-yyyyyy']
    enabled: true, // defaults to true. Plugin can be disabled by setting this to false for Ex: enabled: !!GDPR_Cookie (optional)
    debug: true, // Whether or not display console logs debugs (optional)
    vueRouter: router, // Pass the router instance to automatically sync with router (optional)
    trackOnNextTick: false, // Whether or not call trackView in Vue.nextTick
  });
  app.use(gtm);
});
