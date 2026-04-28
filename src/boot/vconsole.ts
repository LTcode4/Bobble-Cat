import VConsole from 'vconsole';

import { boot } from 'quasar/wrappers';

export default boot(() => {
  const isDevelopmentOrStaging = ['development', 'staging'].includes(
    process.env.QUASAR_ENVIRONMENT as string,
  );
  const urlParams = new URLSearchParams(window.location.search);
  const enableVConsole = urlParams.get('debug') === 'true';
  if (isDevelopmentOrStaging && enableVConsole) {
    const vConsole = new VConsole();
    console.log('VConsole has been enabled', vConsole);
  }
});
