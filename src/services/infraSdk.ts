import axios from 'axios';
import { name as appName } from '../../package.json';

const project = `${appName}-${process.env.QUASAR_ENVIRONMENT}`;

if (appName === 'twodot-quasar-template') {
  console.error('請修改 package.json name 欄位，避免影響統計數據！');
}

const infraApi = axios.create({ baseURL: `${process.env.INTERACTION_INFRA_API}` });

const infraSdk = {
  logInfo: (info: object) => {
    if (process.env.QUASAR_ENVIRONMENT === 'development') return;
    infraApi.post('/log-info', { project, info }).catch(() => {});
  },
  sendPlayStat: (category: string = 'play') => {
    if (process.env.QUASAR_ENVIRONMENT === 'development') return;
    infraApi.post('/play-stat', { project, category }).catch(() => {});
  },
  sendShareStat: () => {
    infraSdk.sendPlayStat('share');
  },
  async uploadImage({
    imageBase64,
    user,
    options = {},
  }: {
    imageBase64: string;
    user: string;
    options?: {
      shortUrl?: { ogImageWidth: string; ogImageHeight: string; ogDescription: string };
      removeBg?: boolean;
    };
  }) {
    const res = await fetch(imageBase64);
    const blob = await res.blob();
    const formData = new FormData();
    formData.append('image', blob, 'image.png');
    formData.append('project', project);
    formData.append('user', user);
    if (options.shortUrl) {
      formData.append('createShortUrl', 'true');
      const { ogDescription, ogImageWidth, ogImageHeight } = options.shortUrl;
      if (ogDescription) formData.append('ogDescription', ogDescription);
      if (ogImageWidth) formData.append('ogImageWidth', ogImageWidth);
      if (ogImageHeight) formData.append('ogImageHeight', ogImageHeight);
    }
    if (options.removeBg) {
      formData.append('removeBg', 'true');
    }
    const { data } = await infraApi.post('/share-images', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return {
      imageId: data.imageId,
      imageUrl: data.url,
      sequenceNumber: data.sequenceNumber,
      shortUrl: data.shortUrl,
    } as {
      imageId: string;
      imageUrl: string;
      sequenceNumber: number;
      shortUrl?: string;
    };
  },
  async getShareImage(shareId: string) {
    return infraApi.get(`/share-images/${shareId}`).then((res) => {
      return res.data.image;
    });
  },
  async img2img({
    imageFile,
    configName,
    useShareImage,
  }: {
    imageFile: File;
    configName: string;
    useShareImage?: boolean;
  }) {
    const formData = new FormData();
    formData.append('image', imageFile);
    formData.append('configName', configName);
    formData.append('project', `${project}`);
    // 設定認證 headers
    if (useShareImage !== undefined) formData.append('useShareImage', useShareImage.toString());
    const { data } = await infraApi.post('/image-effect/v2/img2img', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
        'X-API-KEY': process.env.INFRA_API_KEY || undefined,
      },
      timeout: 5 * 60 * 1000, // 等 5分鐘 timeout
    });
    return data as {
      code: number;
      result?: string;
      error?: string;
      sequenceNumber?: number;
      quota?: {
        remaining: number;
        total: number;
        used: number;
      };
    };
  },
  // 根據流水號取得圖片
  async getImageBySequence(sequenceNumber: number) {
    const { data } = await infraApi.get(
      `/share-images/project/${project}/sequence/${sequenceNumber}`,
    );
    return data as {
      code: number;
      imageId?: string;
      image?: string;
      sequenceNumber?: number;
      user?: string;
      createdAt?: string;
      error?: string;
    };
  },

  // 取得專案所有圖片（分頁）
  async getProjectImages({
    page = 1,
    limit = 50,
    order = 'asc',
  }: {
    page?: number;
    limit?: number;
    order?: 'asc' | 'desc';
  }) {
    const { data } = await infraApi.get(`/share-images/project/${project}`, {
      params: { page, limit, order },
    });
    return data as {
      code: number;
      images?: Array<{
        id: string;
        url: string;
        sequenceNumber: number;
        user: string;
        createdAt: string;
      }>;
      pagination?: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
      };
      error?: string;
    };
  },
};

export { infraSdk };
