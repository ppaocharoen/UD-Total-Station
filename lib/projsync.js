/* UD Total Station — ตัดสินใจซิงก์โครงการระหว่างเครื่องกับบัญชี (กติกาเดียวกับ UD Cost Hub cloudSync)
 * plan(local, remote, synced): local/remote = { id: updatedAt } · synced = { id: updatedAt ตอนซิงก์ครั้งล่าสุด }
 * → [{ id, act }] act = up | down | same | delRemote | delLocal | keepLocal (แก้สองฝั่ง ฝั่งเครื่องใหม่กว่า) | keepRemote
 */
(function (root) {
  function plan(local, remote, synced) {
    const out = [], ids = [...new Set(Object.keys(local).concat(Object.keys(remote)))].sort();
    for (const id of ids) {
      const l = local[id], r = remote[id], s = synced[id], put = act => out.push({ id, act });
      if (l === undefined) { put(s !== undefined && !(r > s) ? 'delRemote' : 'down'); continue; }
      if (r === undefined) { put(s !== undefined && !(l > s) ? 'delLocal' : 'up'); continue; }
      if (l === r) { put('same'); continue; }
      const b = s || 0, lc = l > b, rc = r > b;
      put(lc && rc ? (l > r ? 'keepLocal' : 'keepRemote') : lc ? 'up' : 'down');
    }
    return out;
  }
  const API = { plan };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.ProjSync = API;
})(typeof window !== 'undefined' ? window : globalThis);
