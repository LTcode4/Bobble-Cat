import liff from '@line/liff';
import { useUserStore } from 'src/stores/user-store';
import { setSentryUserInfo } from './sentry';

const userStore = useUserStore();

/**
 * 強制顯示 LINE 授權畫面（使用 LINE Login OAuth）
 *
 * 使用 prompt=consent 參數強制每次都顯示授權畫面
 * 使用 bot_prompt=aggressive 顯示加入好友選項
 *
 * @param options 選項
 * @param options.redirectUri 授權完成後導向的 URL（預設為當前頁面）
 * @param options.botPrompt 加好友提示模式：'normal' | 'aggressive' | 'none'（預設為 'aggressive'）
 */
function forceConsent(options?: {
  redirectUri?: string;
  botPrompt?: 'normal' | 'aggressive' | 'none';
}) {
  const liffId = process.env.QUASAR_LIFF_ID as string;
  if (!liffId) {
    throw new Error('Missing LIFF ID');
  }

  // 從 LIFF ID 取得 Channel ID（前面的數字部分）
  const channelId = liffId.split('-')[0];
  if (!channelId) {
    throw new Error('Invalid LIFF ID format');
  }

  const redirectUri = options?.redirectUri ?? location.origin + location.pathname;
  const botPrompt = options?.botPrompt ?? 'aggressive';

  // 產生隨機 state 防止 CSRF
  const state = Math.random().toString(36).substring(2, 15);

  // 建構 LINE Login OAuth URL
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: channelId,
    redirect_uri: redirectUri,
    scope: 'profile openid',
    state,
    prompt: 'consent',
    bot_prompt: botPrompt,
  });

  const oauthUrl = `https://access.line.me/oauth2/v2.1/authorize?${params.toString()}`;

  // 導向到 LINE Login
  location.href = oauthUrl;
}
function handleLiffError(err: Error) {
  if (['The access token expired', 'The access token revoked'].includes(err.message)) {
    liff.logout();
    window.location.reload();
  } else {
    throw err;
  }
}
function initLiff() {
  const liffId = process.env.QUASAR_LIFF_ID as string;
  return new Promise<void>((resolve, reject) => {
    if (!liffId) reject(new Error('Missing Liff Id'));
    else {
      liff
        .init({ liffId })
        .then(async () => {
          if (!liff.isLoggedIn()) liff.login();
          else {
            const lineProfile = await liff.getProfile();
            userStore.setLineProfile(lineProfile);
            setSentryUserInfo({
              id: lineProfile.userId,
              name: lineProfile.displayName,
            });
            resolve();
          }
        })
        .catch(handleLiffError)
        .catch(reject);
    }
  });
}

export { initLiff, forceConsent };
