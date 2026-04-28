import type { AxiosInstance } from 'axios';
import axios from 'axios';

class API {
  private googleSheetInstance!: AxiosInstance;

  constructor() {
    this.initInstance();
  }

  private initInstance() {
    this.googleSheetInstance = axios.create({
      baseURL: process.env.VITE_SHEET_API_URL ?? '',
      maxBodyLength: Infinity,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    });
  }

  postAPIData(formsData: Record<string, string | string[] | boolean>) {
    const formData = new FormData();
    Object.entries(formsData).forEach(([key, value]) => {
      if (Array.isArray(value)) {
        formData.append(key, value.join(','));
      } else if (typeof value === 'boolean') {
        formData.append(key, value ? '是' : '否');
      } else {
        formData.append(key, value);
      }
    });
    return this.googleSheetInstance.post('', formData);
  }

  getAPIData() {
    return this.googleSheetInstance.get('');
  }
}

export default new API();
