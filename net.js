// 자료 불러오기와 화면 안내. 빈 결과, 느린 응답, 서버 오류, 끊긴 인터넷을 각각 다른 말로 알린다.
//   loadData(): 성공하면 자료를, 실패하면 화면에 쓸 문장을 담은 오류를 돌려준다.
//   SLOW_MS가 지나도 응답이 없으면 onSlow()로 "느리네요"를 먼저 띄우고, LIMIT_MS가 지나면 끊는다.
export const SLOW_MS = 2500, LIMIT_MS = 8000;

export const MESSAGE = {
  slow: '자료를 불러오는 중이에요. 조금 느리네요.',
  timeout: '자료를 불러오지 못했어요 (응답 없음). 3초 전 알림은 그대로 쓸 수 있어요.',
  server: (status) => `자료를 불러오지 못했어요 (서버 응답 ${status}). 3초 전 알림은 그대로 쓸 수 있어요.`,
  broken: '자료를 불러오지 못했어요 (자료가 깨짐). 3초 전 알림은 그대로 쓸 수 있어요.',
  empty: '이번 주 자료가 비어 있어요. 3초 전 알림은 그대로 쓸 수 있어요.',
  offline: '인터넷이 끊겼어요. 3초 전 알림은 그대로 쓸 수 있어요.',
  failed: '자료를 불러오지 못했어요 (연결 실패). 3초 전 알림은 그대로 쓸 수 있어요.',
};

export class LoadError extends Error { constructor(kind, text) { super(text); this.kind = kind; } }

export async function loadData({ url = 'data.json', fetch = globalThis.fetch, online = () => globalThis.navigator?.onLine ?? true, onSlow = () => {}, slowMs = SLOW_MS, limitMs = LIMIT_MS } = {}) {
  const slow = setTimeout(onSlow, slowMs);
  try {
    let res;
    try { res = await fetch(url, { signal: AbortSignal.timeout(limitMs) }); } catch (e) {
      if (e.name === 'TimeoutError' || e.name === 'AbortError') throw new LoadError('timeout', MESSAGE.timeout);
      throw online() ? new LoadError('failed', MESSAGE.failed) : new LoadError('offline', MESSAGE.offline);
    }
    if (!res.ok) throw new LoadError('server', MESSAGE.server(res.status));
    let data; try { data = await res.json(); } catch { throw new LoadError('broken', MESSAGE.broken); }
    if (!data?.products?.length || !data?.ranks?.length) throw new LoadError('empty', MESSAGE.empty);
    return data;
  } finally { clearTimeout(slow); }
}
