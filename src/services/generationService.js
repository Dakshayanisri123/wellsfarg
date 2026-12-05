import apiClient from './api';
import { runSyntheticGeneration } from '../utils/syntheticEngine';

export const generationService = {
  async generateDataset({ payload, useDemoMode }) {
    if (useDemoMode) {
      const result = runSyntheticGeneration(payload);
      return { data: result, source: 'demo' };
    }
    const res = await apiClient.post('/api/generate', payload);
    const job = res.data;
    if (job?.job_id && !job.datasets) {
      const statusRes = await apiClient.get(`/api/generate/${job.job_id}`);
      return { data: statusRes.data, source: 'api' };
    }
    return { data: job, source: 'api' };
  },

  async fetchPreview({ datasetId, useDemoMode, currentResult }) {
    if (useDemoMode) {
      return { data: currentResult, source: 'demo' };
    }
    const res = await apiClient.get(`/api/datasets/${datasetId}/preview`);
    return { data: res.data, source: 'api' };
  },
};
