import { createSeededRng } from './seededRandom.js';
import { DEFECT_CATALOG } from '../data/templates.js';

const FIRST_NAMES = [
  'Avery', 'Jordan', 'Taylor', 'Morgan', 'Riley', 'Casey', 'Cameron', 'Quinn',
  'Reese', 'Parker', 'Rowan', 'Sage', 'Emerson', 'Finley', 'Hayden', 'Dakota',
  'Skyler', 'Blake', 'Drew', 'Kendall', 'Logan', 'Peyton', 'Harper', 'Aiden',
];

const LAST_NAMES = [
  'Mercer', 'Vance', 'Sterling', 'Kensington', 'Whitaker', 'Caldwell', 'Bramwell',
  'Thorne', 'Sinclair', 'Ashford', 'Donovan', 'Prescott', 'Langley', 'Hollis',
  'Sutton', 'Monroe', 'Harlow', 'Ellison', 'Gallagher', 'Keller', 'Navarro', 'Patel',
];

const STREETS = [
  'Oakridge Ave', 'Maplecrest Blvd', 'Cedarwood Ln', 'Pinehurst Dr', 'Riverbend Way',
  'Summit Ridge Rd', 'Harborview Ct', 'Willowbrook Pkwy', 'Meadowlark St', 'Silverstone Ave',
];

const CITIES = [
  'Charlotte, NC', 'Des Moines, IA', 'Minneapolis, MN', 'Phoenix, AZ',
  'San Francisco, CA', 'Dallas, TX', 'Raleigh, NC', 'Denver, CO',
];

/**
 * Generates synthetic datasets + clean baseline + anomaly ledger + validation report
 * deterministically from schema, relationships, distributions, rules, anomalies, and seed.
 */
export function runSyntheticGeneration({
  datasetName,
  schema,
  relationships = [],
  distributions = {},
  businessRules = [],
  anomalies = [],
  scenarioProfile,
  recordsPerEntity = 40,
  entityRecordCounts = {},
  seed = 42,
  preserveIntegrity = true,
  includeCleanBaseline = true,
  enableAnomalyLedger = true,
}) {
  const rng = createSeededRng(seed);
  const generatedAt = new Date().toISOString();
  const entities = schema?.entities || [];

  // Topological order based on relationships so parent PKs exist before child FKs
  const orderedEntities = orderEntitiesByRelationships(entities, relationships);

  const cleanDatasets = {};
  const datasets = {};
  const pkPools = {};
  const anomalyLedger = [];

  // Phase 1: Generate Clean Baseline Records
  orderedEntities.forEach((entity) => {
    const count = Math.max(1, Number(entityRecordCounts[entity.name] ?? recordsPerEntity) || 40);
    const rows = [];
    const pkField = entity.fields.find((f) => f.primaryKey) || entity.fields[0];
    pkPools[entity.name] = [];

    for (let idx = 0; idx < count; idx += 1) {
      const record = {};
      entity.fields.forEach((field) => {
        const distConfig = distributions[`${entity.name}.${field.name}`] || {
          type: scenarioProfile?.defaultDistribution || 'Uniform',
          mean: '',
          stdDev: '',
          step: 1,
          skew: 2.2,
          weights: '',
        };

        // Check FK relationship
        const rel = relationships.find(
          (r) => r.targetEntity === entity.name && r.targetField === field.name
        );
        if (rel && preserveIntegrity && pkPools[rel.sourceEntity]?.length > 0) {
          if (rel.optional && rng.next() < 0.12) {
            record[field.name] = null;
          } else {
            record[field.name] = rng.pick(pkPools[rel.sourceEntity]);
          }
          return;
        }

        record[field.name] = generateFieldValue(field, idx, distConfig, rng, entity.name);
      });

      // Enforce enabled cross-field business rules on clean baseline
      applyBusinessRulesToCleanRecord(record, entity.name, businessRules, rng);

      if (pkField) {
        pkPools[entity.name].push(record[pkField.name]);
      }
      rows.push(record);
    }

    cleanDatasets[entity.name] = rows;
    datasets[entity.name] = rows.map((r) => structuredCloneSafe(r));
  });

  // Phase 2: Inject Deliberate Defects & Record Anomaly Ledger
  const cellAnomalies = {}; // key: `${entity}::${rowIndex}::${field}` -> ledgerEntry
  const rowFlags = {}; // key: `${entity}::${rowIndex}` -> { valid, hasAnomaly, defects: [] }

  const enabledAnomalies = (anomalies || []).filter((a) => a.enabled);
  enabledAnomalies.forEach((rule) => {
    const entityRows = datasets[rule.entity];
    const entityObj = entities.find((e) => e.name === rule.entity);
    if (!entityRows || entityRows.length === 0 || !entityObj) return;

    const fieldObj = entityObj.fields.find((f) => f.name === rule.field) || entityObj.fields[0];
    if (!fieldObj) return;

    const targetCount =
      rule.mode === 'count'
        ? Math.min(entityRows.length, Math.max(1, Number(rule.value) || 1))
        : Math.max(1, Math.round((entityRows.length * Math.min(100, Math.max(1, Number(rule.value) || 5))) / 100));

    const candidateIndices = selectTargetIndices(entityRows, targetCount, rule.method, rng);
    const pkField = entityObj.fields.find((f) => f.primaryKey) || entityObj.fields[0];
    const catalogMeta = DEFECT_CATALOG.find((d) => d.id === rule.defectType) || {
      label: rule.defectType,
      category: 'invalid',
    };

    candidateIndices.forEach((rowIdx) => {
      const row = entityRows[rowIdx];
      const originalVal = row[fieldObj.name];
      const modifiedVal = createDefectiveValue(
        rule.defectType,
        originalVal,
        fieldObj,
        entityRows,
        rowIdx,
        rng
      );

      if (rule.defectType === 'duplicate_records' && rowIdx > 0) {
        // Clone previous row into this slot
        const sourceRow = cleanDatasets[rule.entity][0];
        Object.keys(sourceRow).forEach((k) => {
          row[k] = structuredCloneSafe(sourceRow[k]);
        });
      } else if (rule.defectType === 'schema_drift') {
        row.__unexpected_drift_col = `DRIFT_${rng.int(100, 999)}`;
      } else {
        row[fieldObj.name] = modifiedVal;
        if (rule.defectType === 'duplicate_primary_keys' && originalVal !== modifiedVal) {
          relationships
            .filter((rel) => rel.sourceEntity === rule.entity && rel.sourceField === fieldObj.name)
            .forEach((rel) => {
              (datasets[rel.targetEntity] || []).forEach((childRow) => {
                if (childRow[rel.targetField] === originalVal) {
                  childRow[rel.targetField] = modifiedVal;
                }
              });
            });
        }
      }

      const recId = pkField ? String(row[pkField.name] ?? `row_${rowIdx}`) : `row_${rowIdx}`;
      const ledgerEntry = {
        id: `led_${anomalyLedger.length + 1}`,
        recordId: recId,
        rowIndex: rowIdx,
        entity: rule.entity,
        field: fieldObj.name,
        defectType: rule.defectType,
        defectLabel: catalogMeta.label,
        category: catalogMeta.category, // 'invalid' | 'anomaly'
        originalValue: formatVal(originalVal),
        modifiedValue:
          rule.defectType === 'schema_drift'
            ? `Added __unexpected_drift_col=${row.__unexpected_drift_col}`
            : formatVal(row[fieldObj.name]),
        injectionReason: `${scenarioProfile?.name || 'Custom'} scenario rule (${rule.method || 'random'})`,
        expectedRule: describeExpectedRule(fieldObj, rule.defectType),
        injectionTimestamp: generatedAt,
      };

      if (enableAnomalyLedger) {
        anomalyLedger.push(ledgerEntry);
      }

      const cellKey = `${rule.entity}::${rowIdx}::${fieldObj.name}`;
      cellAnomalies[cellKey] = ledgerEntry;

      const rowKey = `${rule.entity}::${rowIdx}`;
      if (!rowFlags[rowKey]) {
        rowFlags[rowKey] = { valid: true, hasAnomaly: false, defects: [] };
      }
      rowFlags[rowKey].hasAnomaly = true;
      if (catalogMeta.category === 'invalid') {
        rowFlags[rowKey].valid = false;
      }
      rowFlags[rowKey].defects.push(ledgerEntry);
    });
  });

  // Phase 3: Run Full Validation Pass against Schema + Relationships + Rules
  const validation = validateDatasets({
    schema,
    datasets,
    relationships,
    businessRules,
    anomalyLedger,
    cellAnomalies,
  });

  return {
    id: `job_${Date.now()}`,
    datasetName: datasetName || `${schema?.name || 'synthetic'}_dataset`,
    schemaName: schema?.name || 'Custom Schema',
    scenarioName: scenarioProfile?.name || 'Custom',
    seed: Number(seed),
    generatedAt,
    preserveIntegrity,
    datasets,
    cleanDatasets: includeCleanBaseline ? cleanDatasets : null,
    anomalyLedger,
    cellAnomalies,
    rowFlags,
    validation,
  };
}

export function validateDatasets({
  schema,
  datasets,
  relationships = [],
  businessRules = [],
  anomalyLedger = [],
}) {
  const entities = schema?.entities || [];
  const expectedKeys = new Set(
    anomalyLedger.map((e) => `${e.entity}::${e.rowIndex}::${e.field}`)
  );
  const expectedRows = new Set(anomalyLedger.map((e) => `${e.entity}::${e.rowIndex}`));

  let totalRecords = 0;
  let validRecords = 0;
  let invalidRecords = 0;
  let missingValues = 0;
  let duplicateRecords = 0;
  let schemaViolations = 0;
  let referentialViolations = 0;
  let businessRuleViolations = 0;
  let expectedDefectsDetected = 0;
  let unexpectedDefects = 0;

  const defectsByCategory = {};
  const fieldDefects = {};
  const entityStats = {};
  const detectedIssues = [];

  // Build PK lookup per entity for FK checks
  const entityPkSets = {};
  entities.forEach((entity) => {
    const rows = datasets[entity.name] || [];
    const pkField = entity.fields.find((f) => f.primaryKey);
    const set = new Set();
    if (pkField) {
      rows.forEach((r) => {
        if (r[pkField.name] !== null && r[pkField.name] !== undefined && r[pkField.name] !== '') {
          set.add(String(r[pkField.name]));
        }
      });
    }
    entityPkSets[entity.name] = set;
  });

  const checkCounters = {
    requiredFields: { passed: 0, failed: 0, expected: 0 },
    dataTypes: { passed: 0, failed: 0, expected: 0 },
    uniqueConstraints: { passed: 0, failed: 0, expected: 0 },
    primaryKeys: { passed: 0, failed: 0, expected: 0 },
    foreignKeys: { passed: 0, failed: 0, expected: 0 },
    valueRanges: { passed: 0, failed: 0, expected: 0 },
    formats: { passed: 0, failed: 0, expected: 0 },
    crossFieldRules: { passed: 0, failed: 0, expected: 0 },
    distributionChecks: { passed: 0, failed: 0, expected: 0 },
  };

  const bumpCategory = (cat) => {
    defectsByCategory[cat] = (defectsByCategory[cat] || 0) + 1;
  };

  const bumpField = (entityName, fieldName) => {
    const key = `${entityName}.${fieldName}`;
    fieldDefects[key] = (fieldDefects[key] || 0) + 1;
  };

  entities.forEach((entity) => {
    const rows = datasets[entity.name] || [];
    const seenRowSignatures = new Set();
    const uniqueTrackers = {};
    entity.fields.forEach((f) => {
      if (f.unique || f.primaryKey) uniqueTrackers[f.name] = new Set();
    });

    let entValid = 0;
    let entInvalid = 0;

    rows.forEach((row, rowIdx) => {
      totalRecords += 1;
      let rowHasViolation = false;
      const expectedFieldsForRow = new Set(
        anomalyLedger
          .filter((a) => a.entity === entity.name && a.rowIndex === rowIdx)
          .map((a) => a.field)
      );

      // Duplicate whole record check
      const sig = JSON.stringify(row);
      if (seenRowSignatures.has(sig)) {
        duplicateRecords += 1;
        rowHasViolation = true;
        bumpCategory('Duplicate Records');
        if (expectedRows.has(`${entity.name}::${rowIdx}`)) {
          expectedDefectsDetected += 1;
        } else {
          unexpectedDefects += 1;
        }
      } else {
        seenRowSignatures.add(sig);
      }

      // Drift check
      if ('__unexpected_drift_col' in row) {
        schemaViolations += 1;
        rowHasViolation = true;
        bumpCategory('Schema Drift');
        if (expectedRows.has(`${entity.name}::${rowIdx}`)) expectedDefectsDetected += 1;
        else unexpectedDefects += 1;
      }

      // Field-level checks
      entity.fields.forEach((field) => {
        const val = row[field.name];
        const isExpected = expectedKeys.has(`${entity.name}::${rowIdx}::${field.name}`);
        const isMissing = val === null || val === undefined || String(val).trim() === '';

        // Required check
        if (field.required) {
          if (isMissing) {
            missingValues += 1;
            schemaViolations += 1;
            rowHasViolation = true;
            bumpCategory('Missing / Null / Blank');
            bumpField(entity.name, field.name);
            if (isExpected) {
              expectedDefectsDetected += 1;
              checkCounters.requiredFields.expected += 1;
            } else {
              unexpectedDefects += 1;
              checkCounters.requiredFields.failed += 1;
            }
            return;
          }
          checkCounters.requiredFields.passed += 1;
        } else if (isMissing) {
          missingValues += 1;
          return;
        }

        // Primary Key / Unique check
        if (field.primaryKey || field.unique) {
          const tracker = uniqueTrackers[field.name];
          const keyVal = String(val);
          if (tracker.has(keyVal)) {
            duplicateRecords += 1;
            schemaViolations += 1;
            rowHasViolation = true;
            bumpCategory('Duplicate Keys');
            bumpField(entity.name, field.name);
            const targetBucket = field.primaryKey
              ? checkCounters.primaryKeys
              : checkCounters.uniqueConstraints;
            if (isExpected) {
              expectedDefectsDetected += 1;
              targetBucket.expected += 1;
            } else {
              unexpectedDefects += 1;
              targetBucket.failed += 1;
            }
          } else {
            tracker.add(keyVal);
            if (field.primaryKey) checkCounters.primaryKeys.passed += 1;
            else checkCounters.uniqueConstraints.passed += 1;
          }
        }

        // Data type check
        const typeOk = checkDataType(val, field.dataType);
        if (!typeOk) {
          schemaViolations += 1;
          rowHasViolation = true;
          bumpCategory('Invalid Data Type');
          bumpField(entity.name, field.name);
          if (isExpected) {
            expectedDefectsDetected += 1;
            checkCounters.dataTypes.expected += 1;
          } else {
            unexpectedDefects += 1;
            checkCounters.dataTypes.failed += 1;
          }
          return;
        }
        checkCounters.dataTypes.passed += 1;

        // Range check
        if (field.dataType === 'Integer' || field.dataType === 'Decimal') {
          const num = Number(val);
          const minV = field.minValue !== '' ? Number(field.minValue) : null;
          const maxV = field.maxValue !== '' ? Number(field.maxValue) : null;
          if ((minV !== null && num < minV) || (maxV !== null && num > maxV)) {
            schemaViolations += 1;
            rowHasViolation = true;
            bumpCategory('Out-of-Range');
            bumpField(entity.name, field.name);
            if (isExpected) {
              expectedDefectsDetected += 1;
              checkCounters.valueRanges.expected += 1;
            } else {
              unexpectedDefects += 1;
              checkCounters.valueRanges.failed += 1;
            }
          } else {
            checkCounters.valueRanges.passed += 1;
          }
        }

        // String length & format checks
        if (typeof val === 'string') {
          const minL = field.minLength !== '' ? Number(field.minLength) : null;
          const maxL = field.maxLength !== '' ? Number(field.maxLength) : null;
          if ((minL !== null && val.length < minL) || (maxL !== null && val.length > maxL)) {
            schemaViolations += 1;
            rowHasViolation = true;
            bumpCategory('Length Violation');
            bumpField(entity.name, field.name);
            if (isExpected) {
              expectedDefectsDetected += 1;
              checkCounters.formats.expected += 1;
            } else {
              unexpectedDefects += 1;
              checkCounters.formats.failed += 1;
            }
          }

          if (/[\x00-\x1F\x7F]/.test(val) || val.includes('§')) {
            schemaViolations += 1;
            rowHasViolation = true;
            bumpCategory('Illegal Characters');
            bumpField(entity.name, field.name);
            if (isExpected) expectedDefectsDetected += 1;
            else unexpectedDefects += 1;
          }
        }

        // Format checks: Email, URL, Date, Timestamp, Enum
        if (field.dataType === 'Email') {
          const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(val));
          if (!emailOk) {
            schemaViolations += 1;
            rowHasViolation = true;
            bumpCategory('Invalid Format');
            bumpField(entity.name, field.name);
            if (isExpected) {
              expectedDefectsDetected += 1;
              checkCounters.formats.expected += 1;
            } else {
              unexpectedDefects += 1;
              checkCounters.formats.failed += 1;
            }
          } else {
            checkCounters.formats.passed += 1;
          }
        }

        if (field.dataType === 'Enum' && field.enumValues) {
          const allowed = field.enumValues.split(',').map((s) => s.trim()).filter(Boolean);
          if (allowed.length > 0 && !allowed.includes(String(val))) {
            schemaViolations += 1;
            rowHasViolation = true;
            bumpCategory('Invalid Enum');
            bumpField(entity.name, field.name);
            if (isExpected) {
              expectedDefectsDetected += 1;
              checkCounters.formats.expected += 1;
            } else {
              unexpectedDefects += 1;
              checkCounters.formats.failed += 1;
            }
          }
        }
      });

      // Referential Integrity checks
      relationships
        .filter((r) => r.targetEntity === entity.name)
        .forEach((rel) => {
          const fkVal = row[rel.targetField];
          if (fkVal === null || fkVal === undefined || fkVal === '') {
            if (!rel.optional) {
              referentialViolations += 1;
              rowHasViolation = true;
              bumpCategory('Referential Integrity');
              bumpField(entity.name, rel.targetField);
              if (expectedKeys.has(`${entity.name}::${rowIdx}::${rel.targetField}`)) {
                expectedDefectsDetected += 1;
                checkCounters.foreignKeys.expected += 1;
              } else {
                unexpectedDefects += 1;
                checkCounters.foreignKeys.failed += 1;
              }
            }
            return;
          }
          const parentSet = entityPkSets[rel.sourceEntity];
          if (parentSet && !parentSet.has(String(fkVal))) {
            referentialViolations += 1;
            rowHasViolation = true;
            bumpCategory('Referential Integrity');
            bumpField(entity.name, rel.targetField);
            if (expectedKeys.has(`${entity.name}::${rowIdx}::${rel.targetField}`)) {
              expectedDefectsDetected += 1;
              checkCounters.foreignKeys.expected += 1;
            } else {
              unexpectedDefects += 1;
              checkCounters.foreignKeys.failed += 1;
            }
          } else {
            checkCounters.foreignKeys.passed += 1;
          }
        });

      // Cross-field business rules
      businessRules
        .filter((br) => br.enabled && br.entity === entity.name)
        .forEach((br) => {
          const ok = evaluateBusinessRule(row, br);
          if (!ok) {
            businessRuleViolations += 1;
            rowHasViolation = true;
            bumpCategory('Business Rule Violation');
            bumpField(entity.name, br.fieldA);
            if (expectedFieldsForRow.has(br.fieldA) || expectedRows.has(`${entity.name}::${rowIdx}`)) {
              expectedDefectsDetected += 1;
              checkCounters.crossFieldRules.expected += 1;
            } else {
              unexpectedDefects += 1;
              checkCounters.crossFieldRules.failed += 1;
            }
          } else {
            checkCounters.crossFieldRules.passed += 1;
          }
        });

      // Unusual-but-valid injected anomalies (counted as expected anomalies, not invalid failures)
      const validAnomaliesOnRow = anomalyLedger.filter(
        (a) => a.entity === entity.name && a.rowIndex === rowIdx && a.category === 'anomaly'
      );
      if (validAnomaliesOnRow.length > 0) {
        validAnomaliesOnRow.forEach((a) => {
          expectedDefectsDetected += 1;
          bumpCategory(a.defectLabel);
          bumpField(entity.name, a.field);
          checkCounters.distributionChecks.expected += 1;
        });
      }

      if (rowHasViolation) {
        invalidRecords += 1;
        entInvalid += 1;
      } else {
        validRecords += 1;
        entValid += 1;
      }
    });

    entityStats[entity.name] = {
      entity: entity.name,
      total: rows.length,
      valid: entValid,
      invalid: entInvalid,
      passRate: rows.length > 0 ? Number(((entValid / rows.length) * 100).toFixed(1)) : 100,
    };
  });

  // Build Check Table rows
  const checks = [
    toCheckRow('Required Fields', checkCounters.requiredFields, 'Verifies non-null values for required attributes'),
    toCheckRow('Data Types', checkCounters.dataTypes, 'Validates column types against schema definitions'),
    toCheckRow('Unique Constraints', checkCounters.uniqueConstraints, 'Ensures uniqueness on constrained columns'),
    toCheckRow('Primary Keys', checkCounters.primaryKeys, 'Confirms non-null unique primary keys per entity'),
    toCheckRow('Foreign Keys', checkCounters.foreignKeys, 'Checks referential integrity across linked entities'),
    toCheckRow('Value Ranges', checkCounters.valueRanges, 'Checks numeric minimum and maximum boundaries'),
    toCheckRow('Formats & Patterns', checkCounters.formats, 'Validates emails, URLs, enums, dates, and lengths'),
    toCheckRow('Cross-Field Rules', checkCounters.crossFieldRules, 'Evaluates multi-column business logic rules'),
    toCheckRow('Distribution & Drift Checks', checkCounters.distributionChecks, 'Monitors statistical shifts, late events, and spikes'),
  ];

  const validRate = totalRecords > 0 ? Number(((validRecords / totalRecords) * 100).toFixed(1)) : 100;

  return {
    totalRecords,
    validRecords,
    invalidRecords,
    validRate,
    expectedInjectedCount: anomalyLedger.length,
    expectedDefectsDetected,
    unexpectedDefects,
    missingValues,
    duplicateRecords,
    schemaViolations,
    referentialViolations,
    businessRuleViolations,
    defectsByCategory: Object.entries(defectsByCategory).map(([name, count]) => ({ name, count })),
    fieldDefects: Object.entries(fieldDefects)
      .map(([field, count]) => ({ field, count }))
      .sort((a, b) => b.count - a.count),
    entityStats: Object.values(entityStats),
    checks,
    detectedIssues,
  };
}

function toCheckRow(name, counter, description) {
  let status = 'Passed';
  if (counter.failed > 0) status = 'Failed';
  else if (counter.expected > 0) status = 'Expected Injected Defect';
  return {
    name,
    description,
    passed: counter.passed,
    failed: counter.failed,
    expected: counter.expected,
    status,
  };
}

function orderEntitiesByRelationships(entities, relationships) {
  const map = new Map(entities.map((e) => [e.name, e]));
  const inDegree = new Map(entities.map((e) => [e.name, 0]));
  const adj = new Map(entities.map((e) => [e.name, []]));

  relationships.forEach((rel) => {
    if (map.has(rel.sourceEntity) && map.has(rel.targetEntity) && rel.sourceEntity !== rel.targetEntity) {
      adj.get(rel.sourceEntity).push(rel.targetEntity);
      inDegree.set(rel.targetEntity, (inDegree.get(rel.targetEntity) || 0) + 1);
    }
  });

  const queue = entities.filter((e) => (inDegree.get(e.name) || 0) === 0).map((e) => e.name);
  const result = [];
  const visited = new Set();

  while (queue.length > 0) {
    const curr = queue.shift();
    if (visited.has(curr)) continue;
    visited.add(curr);
    result.push(map.get(curr));
    (adj.get(curr) || []).forEach((next) => {
      inDegree.set(next, (inDegree.get(next) || 1) - 1);
      if (inDegree.get(next) <= 0) queue.push(next);
    });
  }

  entities.forEach((e) => {
    if (!visited.has(e.name)) result.push(e);
  });
  return result;
}

function generateFieldValue(field, idx, distConfig, rng, entityName) {
  const minVal = field.minValue !== '' ? Number(field.minValue) : 1;
  const maxVal = field.maxValue !== '' ? Number(field.maxValue) : 10000;
  const distType = distConfig?.type || 'Uniform';

  switch (field.dataType) {
    case 'UUID':
      return rng.uuid();
    case 'Integer': {
      return Math.round(sampleNumeric(minVal, maxVal, idx, distType, distConfig, rng));
    }
    case 'Decimal': {
      const val = sampleNumeric(minVal, maxVal, idx, distType, distConfig, rng);
      return Number(val.toFixed(2));
    }
    case 'Boolean':
      return rng.bool(0.75);
    case 'Date': {
      const baseMs = Date.UTC(2025, 0, 1);
      const offsetDays = distType === 'Sequential' ? idx : rng.int(0, 680);
      const d = new Date(baseMs + offsetDays * 86400000);
      return d.toISOString().slice(0, 10);
    }
    case 'Timestamp': {
      const baseMs = Date.UTC(2026, 10, 1, 8, 0, 0);
      const offsetSec = distType === 'Sequential' ? idx * 45 : rng.int(0, 86400 * 30);
      return new Date(baseMs + offsetSec * 1000).toISOString();
    }
    case 'Email': {
      const f = rng.pick(FIRST_NAMES).toLowerCase();
      const l = rng.pick(LAST_NAMES).toLowerCase();
      return `${f}.${l}.${idx + 1}@example-synth.test`;
    }
    case 'URL': {
      const slug = `${entityName.replace(/_/g, '-')}-${idx + 1}`;
      return `https://sandbox.synthforge.test/hooks/${slug}`;
    }
    case 'Enum': {
      const opts = (field.enumValues || 'ACTIVE, PENDING')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (opts.length === 0) return 'DEFAULT';
      if (distType === 'Weighted' && distConfig.weights) {
        const w = String(distConfig.weights).split(',').map(Number);
        return rng.weightedPick(opts, w);
      }
      if (distType === 'Skewed') {
        const weights = opts.map((_, i) => Math.max(1, opts.length - i) * 2);
        return rng.weightedPick(opts, weights);
      }
      return rng.pick(opts);
    }
    case 'Array':
      return [rng.pick(['AML_CLEAR', 'KYC_OK', 'FAST_RAIL', 'LOW_RISK']), rng.pick(['US_DOMESTIC', 'RETAIL_TIER'])];
    case 'Nested JSON object':
      return {
        channel: rng.pick(['WEB', 'MOBILE', 'API_GW']),
        region: rng.pick(['us-east', 'us-central', 'us-west']),
        traceId: `trc_${rng.int(10000, 99999)}`,
      };
    case 'String':
    default: {
      const lname = field.name.toLowerCase();
      if (lname.includes('name')) return `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`;
      if (lname.includes('phone')) {
        return `${rng.int(200, 989)}-${rng.int(200, 999)}-${rng.int(1000, 9999)}`;
      }
      if (lname.includes('address')) {
        return `${rng.int(100, 9899)} ${rng.pick(STREETS)}, ${rng.pick(CITIES)}`;
      }
      if (lname.includes('account')) {
        return `ACCT-${String(100000 + idx).padStart(6, '0')}`;
      }
      const minLen = field.minLength !== '' ? Number(field.minLength) : 6;
      const maxLen = field.maxLength !== '' ? Number(field.maxLength) : 24;
      const targetLen = Math.max(3, Math.min(maxLen, Math.max(minLen, 10)));
      const prefix = `${field.name.slice(0, 4).toUpperCase()}_${idx + 1}_`;
      return (prefix + 'SYNTHDATAXYZ').slice(0, targetLen);
    }
  }
}

function sampleNumeric(minVal, maxVal, idx, distType, distConfig, rng) {
  const lo = Math.min(minVal, maxVal);
  const hi = Math.max(minVal, maxVal);
  if (distType === 'Sequential') {
    const step = Number(distConfig?.step) || 1;
    const val = lo + idx * step;
    return val > hi ? lo + ((idx * step) % Math.max(1, hi - lo)) : val;
  }
  if (distType === 'Normal') {
    const mean = distConfig?.mean !== '' && distConfig?.mean !== undefined ? Number(distConfig.mean) : (lo + hi) / 2;
    const std = distConfig?.stdDev !== '' && distConfig?.stdDev !== undefined ? Number(distConfig.stdDev) : (hi - lo) / 6;
    const raw = rng.normal(mean, Math.max(0.1, std));
    return Math.min(hi, Math.max(lo, raw));
  }
  if (distType === 'Skewed') {
    const skew = Number(distConfig?.skew) || 2.4;
    return rng.skewed(lo, hi, skew);
  }
  return rng.float(lo, hi, 2);
}

function applyBusinessRulesToCleanRecord(record, entityName, businessRules, rng) {
  (businessRules || [])
    .filter((r) => r.enabled && r.entity === entityName)
    .forEach((rule) => {
      if (rule.ruleType === 'positive' && typeof record[rule.fieldA] === 'number' && record[rule.fieldA] <= 0) {
        record[rule.fieldA] = rng.float(10, 500, 2);
      }
      if (rule.ruleType === 'date_after' && record[rule.fieldA] && record[rule.fieldB]) {
        const dA = new Date(record[rule.fieldA]);
        const dB = new Date(record[rule.fieldB]);
        if (!Number.isNaN(dA.getTime()) && !Number.isNaN(dB.getTime()) && dA <= dB) {
          record[rule.fieldA] = new Date(dB.getTime() + 86400000 * rng.int(1, 30)).toISOString().slice(0, 10);
        }
      }
    });
}

function selectTargetIndices(rows, count, method, rng) {
  const indices = rows.map((_, i) => i);
  if (method === 'burst') {
    const start = Math.max(0, Math.floor(rows.length * 0.4));
    return indices.slice(start, start + count);
  }
  if (method === 'boundary') {
    return indices.slice(0, count);
  }
  // Fisher-Yates deterministic shuffle
  for (let i = indices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng.next() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return indices.slice(0, count);
}

function createDefectiveValue(defectType, originalVal, field, rows, rowIdx, rng) {
  switch (defectType) {
    case 'null_values':
    case 'missing_timestamps':
      return null;
    case 'blank_values':
      return '   ';
    case 'duplicate_primary_keys':
      return rows[0]?.[field.name] ?? originalVal;
    case 'invalid_data_types':
      return field.dataType === 'Integer' || field.dataType === 'Decimal' ? 'NOT_A_NUMBER' : 999999;
    case 'invalid_date_formats':
      return '2026/31/99-BAD-DATE';
    case 'out_of_range_values': {
      const minV = field.minValue !== '' ? Number(field.minValue) : 0;
      const maxV = field.maxValue !== '' ? Number(field.maxValue) : 1000;
      return rng.bool(0.5) ? minV - 250 : maxV + 99999;
    }
    case 'excessive_field_lengths': {
      const maxL = field.maxLength !== '' ? Number(field.maxLength) : 60;
      return 'X'.repeat(maxL + 45);
    }
    case 'invalid_email_formats':
      return 'broken.email.without.at.domain';
    case 'illegal_characters':
      return `${String(originalVal || 'BAD')}§\x07!!`;
    case 'invalid_enum_values':
      return 'UNKNOWN_UNLISTED_STATUS';
    case 'broken_foreign_keys':
    case 'orphan_records':
      return '00000000-0000-4000-8000-ORPHAN000000';
    case 'late_events': {
      const d = new Date(originalVal || Date.now());
      return new Date(d.getTime() - 86400000 * rng.int(5, 14)).toISOString();
    }
    case 'out_of_order_events': {
      const d = new Date(originalVal || Date.now());
      return new Date(d.getTime() - 3600000 * rng.int(12, 48)).toISOString();
    }
    case 'volume_spikes':
    case 'distribution_shifts':
      return typeof originalVal === 'number' ? Number((originalVal * 6.5).toFixed(2)) : originalVal;
    case 'cross_field_inconsistencies':
      return typeof originalVal === 'number' ? -Math.abs(originalVal || 50) : 'INCONSISTENT';
    default:
      return null;
  }
}

function checkDataType(val, dataType) {
  switch (dataType) {
    case 'Integer':
      return typeof val === 'number' && Number.isInteger(val);
    case 'Decimal':
      return typeof val === 'number' && !Number.isNaN(val);
    case 'Boolean':
      return typeof val === 'boolean';
    case 'Date':
      return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val) && !Number.isNaN(Date.parse(val));
    case 'Timestamp':
      return typeof val === 'string' && !Number.isNaN(Date.parse(val));
    case 'UUID':
      return typeof val === 'string' && val.length >= 16;
    case 'URL':
      return typeof val === 'string' && /^https?:\/\/.+/.test(val);
    case 'Array':
      return Array.isArray(val);
    case 'Nested JSON object':
      return val !== null && typeof val === 'object' && !Array.isArray(val);
    default:
      return typeof val === 'string' || typeof val === 'number';
  }
}

function evaluateBusinessRule(row, rule) {
  const valA = row[rule.fieldA];
  if (rule.ruleType === 'positive') {
    return typeof valA === 'number' && valA > 0;
  }
  if (rule.ruleType === 'date_after') {
    const valB = row[rule.fieldB];
    if (!valA || !valB) return true;
    return new Date(valA) > new Date(valB);
  }
  return true;
}

function describeExpectedRule(field, defectType) {
  if (defectType === 'null_values' || defectType === 'blank_values') return `${field.name} must be non-empty`;
  if (defectType === 'out_of_range_values') {
    return `${field.name} in [${field.minValue || '-∞'}, ${field.maxValue || '+∞'}]`;
  }
  if (defectType === 'excessive_field_lengths') return `Length <= ${field.maxLength || 'limit'}`;
  if (defectType === 'invalid_email_formats') return 'Valid RFC email format (user@domain.tld)';
  if (defectType === 'broken_foreign_keys' || defectType === 'orphan_records') {
    return `Valid parent reference (${field.foreignKey || 'parent PK'})`;
  }
  if (defectType === 'late_events') return 'Event timestamp within stream watermark window';
  return `Valid ${field.dataType} conforming to schema constraints`;
}

function formatVal(v) {
  if (v === null) return 'null';
  if (v === undefined) return 'undefined';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

function structuredCloneSafe(obj) {
  return JSON.parse(JSON.stringify(obj));
}
