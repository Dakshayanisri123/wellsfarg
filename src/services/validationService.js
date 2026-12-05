import apiClient from './api';
import { validateDatasets } from '../utils/syntheticEngine';

export const validationService = {
  async validateDataset({ datasetId, schema, datasets, relationships, businessRules, anomalyLedger, useDemoMode }) {
    if (useDemoMode) {
      const validation = validateDatasets({
        schema,
        datasets,
        relationships,
        businessRules,
        anomalyLedger,
      });
      return { data: validation, source: 'demo' };
    }
    const res = await apiClient.post(`/api/datasets/${datasetId}/validate`, {
      schema,
      relationships,
      businessRules,
    });
    return { data: res.data, source: 'api' };
  },

  async getQualityReport({ datasetId, useDemoMode, currentResult }) {
    if (useDemoMode) {
      return { data: currentResult?.validation || null, source: 'demo' };
    }
    const res = await apiClient.get(`/api/datasets/${datasetId}/report`);
    return { data: res.data, source: 'api' };
  },
};
