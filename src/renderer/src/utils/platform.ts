import { CapacitorHttp } from '@capacitor/core';

export const isElectron = () => {
  return typeof window !== 'undefined' && !!window.electron;
};

export const isMobile = () => {
  if (typeof window === 'undefined') return false;
  // Use Capacitor's detection if available
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
};

export const request = async (config: any) => {
  if (isElectron()) {
    // @ts-ignore
    return window.electron.ipcRenderer.invoke('iptv-request', config);
  } else if (isMobile()) {
    try {
      const { method = 'GET', url, params, data, headers } = config;
      
      const response = await CapacitorHttp.request({
        method: method.toUpperCase(),
        url,
        params,
        data,
        headers: {
          'Content-Type': 'application/json',
          ...headers
        }
      });

      return { data: response.data, status: response.status };
    } catch (error) {
      console.error('Mobile request failed:', error);
      throw error;
    }
  } else {
    // Web fallback
    try {
      const { method = 'GET', url, params, data, headers } = config;
      
      const fullUrl = new URL(url);
      if (params) {
        Object.keys(params).forEach(key => fullUrl.searchParams.append(key, params[key]));
      }

      const response = await fetch(fullUrl.toString(), {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...headers
        },
        body: data ? JSON.stringify(data) : undefined,
      });

      const responseData = await response.json();
      return { data: responseData, status: response.status };
    } catch (error) {
      console.error('Web request failed:', error);
      throw error;
    }
  }
};
