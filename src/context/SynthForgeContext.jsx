import React, { createContext, useContext, useState, useCallback, useMemo } from 'react';
import {
  DEMO_TEMPLATES,
  GENERATION_PROFILES,
  INITIAL_DEMO_HISTORY,
} from '../data/templates';
import { API_BASE_URL } from '../services/api';

const SynthForgeContext = createContext(null);

const clone = (obj) => JSON.parse(JSON.stringify(obj));

export function SynthForgeProvider({ children }) {
  const defaultTemplate = DEMO_TEMPLATES[0];

  // Backend Mode: true = Client-Side Demo Engine, false = Live FastAPI Backend
  const [useDemoMode, setUseDemoMode] = useState(true);
  const [apiBaseUrl, setApiBaseUrl] = useState(API_BASE_URL);
  const [projectName, setProjectName] = useState('Wells Fargo QA – Banking Core');

  // Saved Schemas + Active Schema
  const [savedSchemas, setSavedSchemas] = useState(() =>
    DEMO_TEMPLATES.map((t) => clone(t.schema))
  );
  const [activeSchema, setActiveSchema] = useState(() => clone(defaultTemplate.schema));

  // Relationships
  const [relationships, setRelationships] = useState(() => clone(defaultTemplate.relationships));

  // Scenario Lab State
  const [selectedProfileId, setSelectedProfileId] = useState(defaultTemplate.defaultProfileId);
  const [validPercent, setValidPercent] = useState(90);
  const [distributions, setDistributions] = useState({});
  const [businessRules, setBusinessRules] = useState(() => clone(defaultTemplate.businessRules));
  const [anomalies, setAnomalies] = useState(() => clone(defaultTemplate.anomalies));
  const [enableAnomalyLedger, setEnableAnomalyLedger] = useState(true);

  // Generation Studio Config
  const [generationConfig, setGenerationConfig] = useState({
    datasetName: 'banking_etl_synthetic_v1',
    recordsPerEntity: defaultTemplate.defaultRecordCount,
    entityRecordCounts: {},
    seed: 42,
    outputFormats: defaultTemplate.defaultFormats,
    preserveIntegrity: true,
    includeCleanBaseline: true,
  });

  // Generated Dataset Result & History
  const [generatedResult, setGeneratedResult] = useState(null);
  const [history, setHistory] = useState(INITIAL_DEMO_HISTORY);

  // Notifications
  const [notifications, setNotifications] = useState([
    {
      id: 'n_1',
      title: 'Demo Mode Active',
      detail: 'Running deterministic client-side synthetic engine. Switch to FastAPI backend in Settings anytime.',
      time: 'Just now',
      read: false,
    },
    {
      id: 'n_2',
      title: '4 Hackathon Scenarios Ready',
      detail: 'Relational ETL, Streaming Events, API Payloads, and Web Forms templates are loaded.',
      time: 'Today',
      read: false,
    },
  ]);

  const addNotification = useCallback((title, detail) => {
    setNotifications((prev) => [
      {
        id: `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title,
        detail,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        read: false,
      },
      ...prev.slice(0, 14),
    ]);
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const selectedProfile = useMemo(
    () => GENERATION_PROFILES.find((p) => p.id === selectedProfileId) || GENERATION_PROFILES[3],
    [selectedProfileId]
  );

  const selectScenarioProfile = useCallback((profileId) => {
    setSelectedProfileId(profileId);
    const prof = GENERATION_PROFILES.find((p) => p.id === profileId);
    if (prof) {
      setValidPercent(prof.validPct);
      if (profileId === 'all_valid') {
        setAnomalies((prev) => prev.map((a) => ({ ...a, enabled: false })));
      } else if (profileId !== 'custom') {
        setAnomalies((prev) => prev.map((a) => ({ ...a, enabled: true })));
      }
    }
  }, []);

  const saveSchemaToLibrary = useCallback(
    (schemaToSave) => {
      const copy = clone(schemaToSave);
      setActiveSchema(copy);
      setSavedSchemas((prev) => {
        const exists = prev.some((s) => s.id === copy.id);
        if (exists) return prev.map((s) => (s.id === copy.id ? copy : s));
        return [copy, ...prev];
      });
      addNotification('Schema Saved', `"${copy.name}" (${copy.entities.length} entities) saved to workspace.`);
    },
    [addNotification]
  );

  const selectSavedSchema = useCallback(
    (schemaId) => {
      const found = savedSchemas.find((s) => s.id === schemaId);
      if (!found) return;
      setActiveSchema(clone(found));
      // Also restore relationships implied by FK fields if none match
      const entityNames = new Set(found.entities.map((e) => e.name));
      setRelationships((prev) =>
        prev.filter((r) => entityNames.has(r.sourceEntity) && entityNames.has(r.targetEntity))
      );
      addNotification('Schema Loaded', `Active schema switched to "${found.name}".`);
    },
    [savedSchemas, addNotification]
  );

  const loadTemplate = useCallback(
    (templateId) => {
      const tpl = DEMO_TEMPLATES.find((t) => t.id === templateId);
      if (!tpl) return null;

      const schemaCopy = clone(tpl.schema);
      setActiveSchema(schemaCopy);
      setSavedSchemas((prev) => {
        const exists = prev.some((s) => s.id === schemaCopy.id);
        return exists ? prev.map((s) => (s.id === schemaCopy.id ? schemaCopy : s)) : [schemaCopy, ...prev];
      });
      setRelationships(clone(tpl.relationships));
      setBusinessRules(clone(tpl.businessRules));
      setAnomalies(clone(tpl.anomalies));
      setDistributions({});

      const prof = GENERATION_PROFILES.find((p) => p.id === tpl.defaultProfileId) || GENERATION_PROFILES[3];
      setSelectedProfileId(prof.id);
      setValidPercent(prof.validPct);

      setGenerationConfig((prev) => ({
        ...prev,
        datasetName: `${tpl.id}_dataset_v1`,
        recordsPerEntity: tpl.defaultRecordCount,
        entityRecordCounts: {},
        outputFormats: [...tpl.defaultFormats],
      }));

      setProjectName(`SynthForge – ${tpl.title}`);
      addNotification('Template Loaded', `${tpl.title} schema, rules, and anomaly profile loaded.`);
      return tpl;
    },
    [addNotification]
  );

  const recordGenerationRun = useCallback(
    (result) => {
      setGeneratedResult(result);
      const entry = {
        id: result.id,
        datasetName: result.datasetName,
        scenario: result.scenarioName,
        profileName: selectedProfile.name,
        recordCount: result.validation?.totalRecords || 0,
        createdAt: new Date(result.generatedAt).toLocaleString(),
        status: result.validation?.unexpectedDefects === 0 ? 'Validated' : 'Attention',
        validRate: result.validation?.validRate ?? 100,
        defectsInjected: result.anomalyLedger?.length ?? 0,
        seed: result.seed,
        isDemoHistory: useDemoMode,
        snapshot: {
          schema: clone(activeSchema),
          relationships: clone(relationships),
          businessRules: clone(businessRules),
          anomalies: clone(anomalies),
          selectedProfileId,
          generationConfig: clone(generationConfig),
        },
      };
      setHistory((prev) => [entry, ...prev]);
      addNotification(
        'Dataset Generated',
        `${result.datasetName}: ${entry.recordCount} records (${entry.validRate}% valid).`
      );
    },
    [selectedProfile, useDemoMode, activeSchema, relationships, businessRules, anomalies, selectedProfileId, generationConfig, addNotification]
  );

  const replayFromHistory = useCallback(
    (historyItem) => {
      if (historyItem.snapshot) {
        setActiveSchema(clone(historyItem.snapshot.schema));
        setRelationships(clone(historyItem.snapshot.relationships));
        setBusinessRules(clone(historyItem.snapshot.businessRules));
        setAnomalies(clone(historyItem.snapshot.anomalies));
        setSelectedProfileId(historyItem.snapshot.selectedProfileId);
        setGenerationConfig(clone(historyItem.snapshot.generationConfig));
        addNotification('Configuration Restored', `Replaying settings from "${historyItem.datasetName}" (seed ${historyItem.seed}).`);
        return true;
      }
      if (historyItem.templateId) {
        loadTemplate(historyItem.templateId);
        setGenerationConfig((prev) => ({
          ...prev,
          datasetName: `${historyItem.datasetName}_replay`,
          seed: historyItem.seed || 42,
        }));
        return true;
      }
      return false;
    },
    [addNotification, loadTemplate]
  );

  const value = {
    useDemoMode,
    setUseDemoMode,
    apiBaseUrl,
    setApiBaseUrl,
    projectName,
    setProjectName,
    savedSchemas,
    activeSchema,
    setActiveSchema,
    saveSchemaToLibrary,
    selectSavedSchema,
    relationships,
    setRelationships,
    selectedProfileId,
    selectedProfile,
    selectScenarioProfile,
    validPercent,
    setValidPercent,
    distributions,
    setDistributions,
    businessRules,
    setBusinessRules,
    anomalies,
    setAnomalies,
    enableAnomalyLedger,
    setEnableAnomalyLedger,
    generationConfig,
    setGenerationConfig,
    generatedResult,
    setGeneratedResult,
    recordGenerationRun,
    history,
    setHistory,
    replayFromHistory,
    loadTemplate,
    notifications,
    addNotification,
    markAllNotificationsRead,
  };

  return <SynthForgeContext.Provider value={value}>{children}</SynthForgeContext.Provider>;
}

export function useSynthForge() {
  const ctx = useContext(SynthForgeContext);
  if (!ctx) throw new Error('useSynthForge must be used within SynthForgeProvider');
  return ctx;
}
