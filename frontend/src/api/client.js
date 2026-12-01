// AppSync 호출 + 요청 기록(요청 흐름 보기용)
const API_URL = import.meta.env.VITE_APPSYNC_URL;
const API_KEY = import.meta.env.VITE_APPSYNC_API_KEY;

const MAX_RECORDS = 5; // 이번 방문의 최근 5개만 (새로고침하면 비워짐)
let records = [];
let nextId = 1;
const listeners = new Set();

function saveRecord(record) {
  records = [record, ...records].slice(0, MAX_RECORDS);
  listeners.forEach((fn) => fn(records));
}

// 요청 흐름 패널에서 쓸 함수들
export function getRecords() {
  return records;
}

export function subscribeRecords(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function getOperationName(query) {
  const match = query.match(/(?:query|mutation)\s+(\w+)/);
  return match ? match[1] : "Anonymous";
}

export class GraphQLRequestError extends Error {
  constructor(message, type, record) {
    super(message);
    this.name = "GraphQLRequestError";
    this.type = type; // 예: ValidationError, UnauthorizedException, NetworkError
    this.record = record;
  }
}

export async function graphql(query, variables = {}) {
  const record = {
    id: nextId++,
    operationName: getOperationName(query),
    query,
    variables, // API 키(헤더)는 기록하지 않음
    startedAt: new Date().toISOString(),
    durationMs: null,
    response: null,
    error: null,
  };
  const start = performance.now();

  try {
    if (!API_URL || !API_KEY) {
      throw new GraphQLRequestError(
        ".env.local의 VITE_APPSYNC_URL / VITE_APPSYNC_API_KEY를 확인하세요.",
        "ConfigError",
        record,
      );
    }

    const res = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": API_KEY,
      },
      body: JSON.stringify({ query, variables }),
    });

    const json = await res.json();
    record.durationMs = Math.round(performance.now() - start);
    record.response = json;

    if (!res.ok || json.errors) {
      const first = json.errors && json.errors[0];
      const message = first ? first.message : `HTTP ${res.status}`;
      const type =
        first && first.errorType ? first.errorType : `HTTP_${res.status}`;
      record.error = { message, type };
      throw new GraphQLRequestError(message, type, record);
    }

    return json.data;
  } catch (err) {
    if (record.durationMs === null) {
      record.durationMs = Math.round(performance.now() - start);
    }
    if (err instanceof GraphQLRequestError) {
      if (!record.error)
        record.error = { message: err.message, type: err.type };
      throw err;
    }
    // fetch 자체 실패 (인터넷 끊김, 주소 오타 등)
    record.error = { message: err.message, type: "NetworkError" };
    throw new GraphQLRequestError(err.message, "NetworkError", record);
  } finally {
    saveRecord(record);
  }
}
