import apiClient from './api';
import { parseSchemaContent } from '../utils/schemaParser';

export const schemaService = {
  async listSchemas({ useDemoMode, currentSchemas = [] }) {
    if (useDemoMode) {
      return { data: currentSchemas, source: 'demo' };
    }
    const res = await apiClient.get('/api/schemas');
    return { data: res.data, source: 'api' };
  },

  async saveSchema({ schema, useDemoMode }) {
    if (useDemoMode) {
      return { data: { ...schema, savedAt: new Date().toISOString() }, source: 'demo' };
    }
    if (schema.remoteId) {
      const res = await apiClient.put(`/api/schemas/${schema.remoteId}`, schema);
      return { data: res.data, source: 'api' };
    }
    const res = await apiClient.post('/api/schemas', schema);
    return { data: res.data, source: 'api' };
  },

  async importSchema({ file, content, useDemoMode }) {
    if (useDemoMode) {
      const parsed = parseSchemaContent(content, file.name);
      if (!parsed.ok) {
        throw new Error(parsed.errors.join(' '));
      }
      return { data: parsed, source: 'demo' };
    }
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post('/api/schemas/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return { data: res.data, source: 'api' };
  },
};
