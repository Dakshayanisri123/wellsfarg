import apiClient from './api';
import { INITIAL_DEMO_HISTORY } from '../data/templates';

export const exportService = {
  async downloadRemoteFile({ datasetId, fileName, format }) {
    const res = await apiClient.get(`/api/datasets/${datasetId}/download`, {
      params: { file: fileName, format },
      responseType: 'blob',
    });
    return res.data;
  },
};

export const historyService = {
  async listHistory({ useDemoMode, localHistory }) {
    if (useDemoMode) {
      return {
        data: localHistory && localHistory.length > 0 ? localHistory : INITIAL_DEMO_HISTORY,
        source: 'demo',
      };
    }
    const res = await apiClient.get('/api/history');
    return { data: res.data, source: 'api' };
  },
};
