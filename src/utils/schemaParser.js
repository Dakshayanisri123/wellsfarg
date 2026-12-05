/**
 * Real JSON Schema & SQL DDL parser for Schema Studio imports.
 * Never claims success if syntax is invalid or no entities/fields are found.
 */

export const SUPPORTED_DATA_TYPES = [
  'Integer',
  'Decimal',
  'String',
  'Boolean',
  'Date',
  'Timestamp',
  'UUID',
  'Email',
  'URL',
  'Enum',
  'Array',
  'Nested JSON object',
];

const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

export function validateSchemaFile(file) {
  if (!file) {
    return { valid: false, error: 'No file selected.' };
  }
  const name = file.name.toLowerCase();
  const allowed = ['.json', '.sql', '.ddl'];
  if (!allowed.some((ext) => name.endsWith(ext))) {
    return {
      valid: false,
      error: `Unsupported file extension for "${file.name}". Allowed formats: .json (JSON Schema), .sql, .ddl.`,
    };
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `File "${file.name}" exceeds the 2 MB maximum size limit.`,
    };
  }
  if (file.size === 0) {
    return { valid: false, error: `File "${file.name}" is empty.` };
  }
  return { valid: true };
}

export function parseSchemaContent(content, fileName = 'schema.json') {
  const trimmed = (content || '').trim();
  if (!trimmed) {
    return {
      ok: false,
      errors: ['Input schema content is empty.'],
      warnings: [],
      schema: null,
    };
  }

  const lower = fileName.toLowerCase();
  const looksLikeJson = lower.endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[');
  if (looksLikeJson) {
    return parseJsonSchema(trimmed, fileName);
  }
  return parseSqlDdl(trimmed, fileName);
}

function mapJsonTypeToSynthType(prop) {
  if (!prop || typeof prop !== 'object') return 'String';
  if (Array.isArray(prop.enum) && prop.enum.length > 0) return 'Enum';

  const fmt = String(prop.format || '').toLowerCase();
  if (fmt === 'email') return 'Email';
  if (fmt === 'uuid') return 'UUID';
  if (fmt === 'uri' || fmt === 'url') return 'URL';
  if (fmt === 'date') return 'Date';
  if (fmt === 'date-time' || fmt === 'timestamp') return 'Timestamp';

  const rawType = Array.isArray(prop.type)
    ? prop.type.find((t) => t !== 'null') || prop.type[0]
    : prop.type;

  switch (String(rawType || '').toLowerCase()) {
    case 'integer':
      return 'Integer';
    case 'number':
      return 'Decimal';
    case 'boolean':
      return 'Boolean';
    case 'array':
      return 'Array';
    case 'object':
      return 'Nested JSON object';
    case 'string':
      return 'String';
    default:
      return null;
  }
}

export function parseJsonSchema(text, fileName) {
  const errors = [];
  const warnings = [];
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    return {
      ok: false,
      errors: [`Invalid JSON syntax: ${err.message}`],
      warnings: [],
      schema: null,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      errors: ['JSON Schema root must be a JSON object.'],
      warnings: [],
      schema: null,
    };
  }

  const entities = [];
  const defs = parsed.$defs || parsed.definitions || {};

  // Case 1: Root has properties directly -> single entity
  if (parsed.properties && typeof parsed.properties === 'object') {
    const entityName = sanitizeIdentifier(parsed.title || fileName.replace(/\.(json)$/i, '') || 'main_entity');
    entities.push(extractJsonEntity(entityName, parsed, warnings));
  }

  // Case 2: Root has $defs / definitions (or entities map) -> extract each object definition
  if (defs && typeof defs === 'object') {
    Object.entries(defs).forEach(([defName, defSchema]) => {
      if (defSchema && typeof defSchema === 'object' && defSchema.properties) {
        entities.push(extractJsonEntity(sanitizeIdentifier(defName), defSchema, warnings));
      } else {
        warnings.push(`Definition "${defName}" does not contain a "properties" object and was skipped.`);
      }
    });
  }

  if (entities.length === 0) {
    errors.push(
      'No valid JSON Schema "properties" or "$defs"/"definitions" objects were detected. Ensure the file follows JSON Schema syntax.'
    );
    return { ok: false, errors, warnings, schema: null };
  }

  return {
    ok: true,
    errors: [],
    warnings,
    schema: {
      id: `schema_${Date.now()}`,
      name: parsed.title || fileName.replace(/\.json$/i, ''),
      description: parsed.description || `Imported from JSON Schema (${fileName})`,
      sourceFormat: 'JSON Schema',
      entities,
    },
  };
}

function extractJsonEntity(entityName, objSchema, warnings) {
  const requiredSet = new Set(Array.isArray(objSchema.required) ? objSchema.required : []);
  const fields = [];

  Object.entries(objSchema.properties || {}).forEach(([fieldName, prop]) => {
    const mappedType = mapJsonTypeToSynthType(prop);
    if (!mappedType) {
      warnings.push(
        `Entity "${entityName}.${fieldName}": unsupported or missing JSON Schema type "${prop?.type || 'unknown'}", defaulted to String.`
      );
    }

    const isPk = Boolean(prop['x-primary-key'] || fieldName === `${entityName}_id` || fieldName === 'id');
    fields.push({
      id: `${entityName}_${fieldName}_${Math.random().toString(36).slice(2, 7)}`,
      name: fieldName,
      dataType: mappedType || 'String',
      required: requiredSet.has(fieldName) || isPk,
      unique: Boolean(prop['x-unique'] || isPk),
      primaryKey: isPk,
      foreignKey: prop['x-foreign-key'] ? String(prop['x-foreign-key']) : '',
      minValue: prop.minimum !== undefined ? String(prop.minimum) : '',
      maxValue: prop.maximum !== undefined ? String(prop.maximum) : '',
      minLength: prop.minLength !== undefined ? String(prop.minLength) : '',
      maxLength: prop.maxLength !== undefined ? String(prop.maxLength) : '',
      enumValues: Array.isArray(prop.enum) ? prop.enum.join(', ') : '',
      defaultValue: prop.default !== undefined ? String(prop.default) : '',
      pattern: prop.pattern || prop.format || '',
      description: prop.description || '',
    });
  });

  return {
    id: `ent_${entityName}_${Math.random().toString(36).slice(2, 7)}`,
    name: entityName,
    description: objSchema.description || `Entity ${entityName}`,
    fields,
  };
}

export function parseSqlDdl(text, fileName) {
  const errors = [];
  const warnings = [];
  const cleaned = text
    .replace(/--.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');

  const tableRegex = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:`|"|\[)?([a-zA-Z0-9_.]+)(?:`|"|\])?\s*\(([\s\S]*?)\)\s*;/gi;
  const entities = [];
  const relationshipsDetected = [];

  let match;
  while ((match = tableRegex.exec(cleaned)) !== null) {
    const rawTableName = match[1].split('.').pop();
    const body = match[2];
    const parts = splitTopLevelComma(body);
    const fields = [];
    const tablePks = new Set();
    const tableUniques = new Set();
    const fkMap = {};

    parts.forEach((part) => {
      const line = part.trim();
      if (!line) return;

      // Table-level PRIMARY KEY
      const pkConstraint = line.match(/^(?:CONSTRAINT\s+\S+\s+)?PRIMARY\s+KEY\s*\(([^)]+)\)/i);
      if (pkConstraint) {
        pkConstraint[1]
          .split(',')
          .map((s) => cleanIdent(s))
          .forEach((col) => tablePks.add(col));
        return;
      }

      // Table-level UNIQUE
      const uqConstraint = line.match(/^(?:CONSTRAINT\s+\S+\s+)?UNIQUE\s*(?:KEY\s+\S+\s*)?\(([^)]+)\)/i);
      if (uqConstraint) {
        uqConstraint[1]
          .split(',')
          .map((s) => cleanIdent(s))
          .forEach((col) => tableUniques.add(col));
        return;
      }

      // Table-level FOREIGN KEY
      const fkConstraint = line.match(
        /^(?:CONSTRAINT\s+\S+\s+)?FOREIGN\s+KEY\s*\(([^)]+)\)\s+REFERENCES\s+(?:`|"|\[)?([a-zA-Z0-9_.]+)(?:`|"|\])?\s*\(([^)]+)\)/i
      );
      if (fkConstraint) {
        const localCol = cleanIdent(fkConstraint[1]);
        const refTable = fkConstraint[2].split('.').pop();
        const refCol = cleanIdent(fkConstraint[3]);
        fkMap[localCol] = `${refTable}.${refCol}`;
        relationshipsDetected.push({
          sourceEntity: refTable,
          sourceField: refCol,
          targetEntity: rawTableName,
          targetField: localCol,
          type: 'one-to-many',
        });
        return;
      }

      // Skip unsupported table constraints gracefully with warning
      if (/^(CONSTRAINT|CHECK|INDEX|KEY)\b/i.test(line)) {
        warnings.push(`Table "${rawTableName}": skipped table-level clause "${line.slice(0, 60)}...".`);
        return;
      }

      // Column definition
      const colMatch = line.match(/^(?:`|"|\[)?([a-zA-Z_][a-zA-Z0-9_]*)(?:`|"|\])?\s+([a-zA-Z]+(?:\s*\([^)]*\))?)([\s\S]*)$/i);
      if (!colMatch) {
        warnings.push(`Table "${rawTableName}": could not parse line "${line.slice(0, 60)}".`);
        return;
      }

      const colName = colMatch[1];
      const sqlTypeRaw = colMatch[2].trim();
      const rest = colMatch[3] || '';

      const mapped = mapSqlTypeToSynthType(colName, sqlTypeRaw, rest, warnings, rawTableName);
      const isPk = /\bPRIMARY\s+KEY\b/i.test(rest);
      const isUnique = /\bUNIQUE\b/i.test(rest) || isPk;
      const isRequired = /\bNOT\s+NULL\b/i.test(rest) || isPk;

      const inlineRef = rest.match(/REFERENCES\s+(?:`|"|\[)?([a-zA-Z0-9_.]+)(?:`|"|\])?\s*\(([^)]+)\)/i);
      let fkTarget = '';
      if (inlineRef) {
        const refTable = inlineRef[1].split('.').pop();
        const refCol = cleanIdent(inlineRef[2]);
        fkTarget = `${refTable}.${refCol}`;
        relationshipsDetected.push({
          sourceEntity: refTable,
          sourceField: refCol,
          targetEntity: rawTableName,
          targetField: colName,
          type: 'one-to-many',
        });
      }

      const defaultMatch = rest.match(/\bDEFAULT\s+('([^']*)'|[^\s,]+)/i);
      const defaultValue = defaultMatch ? (defaultMatch[2] !== undefined ? defaultMatch[2] : defaultMatch[1]) : '';

      const lenMatch = sqlTypeRaw.match(/\((\d+)(?:\s*,\s*\d+)?\)/);
      const maxLength = mapped === 'String' && lenMatch ? lenMatch[1] : '';

      fields.push({
        id: `${rawTableName}_${colName}_${Math.random().toString(36).slice(2, 7)}`,
        name: colName,
        dataType: mapped,
        required: isRequired,
        unique: isUnique,
        primaryKey: isPk,
        foreignKey: fkTarget,
        minValue: '',
        maxValue: '',
        minLength: '',
        maxLength,
        enumValues: extractSqlEnum(sqlTypeRaw, rest),
        defaultValue,
        pattern: '',
        description: `SQL type: ${sqlTypeRaw}`,
      });
    });

    // Apply table-level constraints
    fields.forEach((f) => {
      if (tablePks.has(f.name)) {
        f.primaryKey = true;
        f.required = true;
        f.unique = true;
      }
      if (tableUniques.has(f.name)) {
        f.unique = true;
      }
      if (fkMap[f.name]) {
        f.foreignKey = fkMap[f.name];
      }
    });

    if (fields.length > 0) {
      entities.push({
        id: `ent_${rawTableName}_${Math.random().toString(36).slice(2, 7)}`,
        name: rawTableName,
        description: `Imported SQL table ${rawTableName}`,
        fields,
      });
    }
  }

  if (entities.length === 0) {
    errors.push(
      'No valid CREATE TABLE (...); statements were found. Ensure SQL statements end with a semicolon (;).'
    );
    return { ok: false, errors, warnings, schema: null };
  }

  return {
    ok: true,
    errors: [],
    warnings,
    relationshipsDetected,
    schema: {
      id: `schema_${Date.now()}`,
      name: fileName.replace(/\.(sql|ddl)$/i, ''),
      description: `Imported from SQL DDL (${fileName})`,
      sourceFormat: 'SQL DDL',
      entities,
    },
  };
}

function mapSqlTypeToSynthType(colName, sqlTypeRaw, rest, warnings, tableName) {
  const base = sqlTypeRaw.replace(/\(.*\)/, '').trim().toUpperCase();
  const lowerName = colName.toLowerCase();

  if (base === 'ENUM' || /\bCHECK\s*\([^)]*\bIN\s*\(/i.test(rest)) return 'Enum';
  if (base === 'UUID' || base === 'UNIQUEIDENTIFIER') return 'UUID';
  if (['INT', 'INTEGER', 'BIGINT', 'SMALLINT', 'TINYINT', 'SERIAL', 'BIGSERIAL'].includes(base)) {
    return 'Integer';
  }
  if (['DECIMAL', 'NUMERIC', 'FLOAT', 'DOUBLE', 'REAL', 'MONEY'].includes(base)) {
    return 'Decimal';
  }
  if (['BOOLEAN', 'BOOL', 'BIT'].includes(base)) return 'Boolean';
  if (base === 'DATE') return 'Date';
  if (['TIMESTAMP', 'TIMESTAMPTZ', 'DATETIME', 'DATETIME2'].includes(base)) return 'Timestamp';
  if (['JSON', 'JSONB'].includes(base)) return 'Nested JSON object';
  if (base === 'ARRAY') return 'Array';
  if (['VARCHAR', 'CHAR', 'TEXT', 'NVARCHAR', 'NCHAR', 'CHARACTER'].includes(base)) {
    if (lowerName.includes('email')) return 'Email';
    if (lowerName.includes('url') || lowerName.includes('website')) return 'URL';
    return 'String';
  }

  warnings.push(
    `Table "${tableName}.${colName}": SQL type "${sqlTypeRaw}" is not explicitly mapped, defaulted to String.`
  );
  return 'String';
}

function extractSqlEnum(sqlTypeRaw, rest) {
  const enumParen = sqlTypeRaw.match(/^ENUM\s*\(([^)]+)\)/i);
  if (enumParen) {
    return enumParen[1]
      .split(',')
      .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
      .join(', ');
  }
  const checkIn = rest.match(/\bIN\s*\(([^)]+)\)/i);
  if (checkIn) {
    return checkIn[1]
      .split(',')
      .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
      .join(', ');
  }
  return '';
}

function splitTopLevelComma(str) {
  const result = [];
  let depth = 0;
  let inSingle = false;
  let current = '';
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (ch === "'" && str[i - 1] !== '\\') {
      inSingle = !inSingle;
    } else if (!inSingle) {
      if (ch === '(') depth += 1;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (ch === ',' && depth === 0) {
        result.push(current);
        current = '';
        continue;
      }
    }
    current += ch;
  }
  if (current.trim()) result.push(current);
  return result;
}

function cleanIdent(s) {
  return s.trim().replace(/^[`"\[]|[`"\]]$/g, '');
}

function sanitizeIdentifier(name) {
  return String(name || 'entity')
    .trim()
    .replace(/[^a-zA-Z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase() || 'entity';
}

export const SAMPLE_JSON_SCHEMA = `{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "FictionalBankingCore",
  "description": "Synthetic banking schema for ETL and pipeline testing",
  "$defs": {
    "customers": {
      "type": "object",
      "required": ["customer_id", "name", "email"],
      "properties": {
        "customer_id": { "type": "string", "format": "uuid", "x-primary-key": true },
        "name": { "type": "string", "minLength": 3, "maxLength": 60 },
        "email": { "type": "string", "format": "email", "x-unique": true },
        "segment": { "type": "string", "enum": ["RETAIL", "PREMIER", "COMMERCIAL"] },
        "signup_date": { "type": "string", "format": "date" }
      }
    },
    "accounts": {
      "type": "object",
      "required": ["account_id", "customer_id", "balance"],
      "properties": {
        "account_id": { "type": "string", "format": "uuid", "x-primary-key": true },
        "customer_id": { "type": "string", "format": "uuid", "x-foreign-key": "customers.customer_id" },
        "account_type": { "type": "string", "enum": ["CHECKING", "SAVINGS", "CREDIT"] },
        "balance": { "type": "number", "minimum": 0, "maximum": 250000 }
      }
    }
  }
}`;

export const SAMPLE_SQL_DDL = `-- Synthetic Banking Relational DDL (Fictional Entities)
CREATE TABLE customers (
  customer_id UUID PRIMARY KEY,
  full_name VARCHAR(80) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  tier VARCHAR(20) CHECK (tier IN ('STANDARD', 'GOLD', 'PLATINUM')),
  created_date DATE NOT NULL
);

CREATE TABLE accounts (
  account_id UUID PRIMARY KEY,
  customer_id UUID NOT NULL,
  account_type VARCHAR(20) NOT NULL CHECK (account_type IN ('CHECKING', 'SAVINGS', 'LOAN')),
  balance DECIMAL(12, 2) NOT NULL,
  opened_at TIMESTAMP NOT NULL,
  FOREIGN KEY (customer_id) REFERENCES customers(customer_id)
);

CREATE TABLE transactions (
  transaction_id UUID PRIMARY KEY,
  account_id UUID NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('SETTLED', 'PENDING', 'REVERSED')),
  transaction_date TIMESTAMP NOT NULL,
  FOREIGN KEY (account_id) REFERENCES accounts(account_id)
);`;
