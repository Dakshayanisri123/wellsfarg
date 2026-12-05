import apiClient from './api';

export const relationshipService = {
  async saveRelationships({ schemaId, relationships, useDemoMode }) {
    if (useDemoMode) {
      return { data: { schemaId, relationships, savedAt: new Date().toISOString() }, source: 'demo' };
    }
    const res = await apiClient.post('/api/relationships', { schemaId, relationships });
    return { data: res.data, source: 'api' };
  },
};

export const scenarioService = {
  async saveScenario({ scenarioConfig, useDemoMode }) {
    if (useDemoMode) {
      return { data: { ...scenarioConfig, savedAt: new Date().toISOString() }, source: 'demo' };
    }
    const res = await apiClient.post('/api/scenarios', scenarioConfig);
    return { data: res.data, source: 'api' };
  },
};
