import {query} from "./rpc.mjs";

export const pageSize = 8;
export const maxTokenId = 999999999;

// Both pilot realms mint consecutive decimal IDs starting at one and expose no burn.
// Onyx v1 Stamps exposes OwnerOf but has no public supply counter.
export async function catalogPage(config, collection, after, read=query) {
  const realm = config.realms[collection];
  const ceiling = Math.min(after + pageSize + 1, maxTokenId);
  let end, total;
  if (collection === "guardians") {
    const raw = await read(config.rpc, "vm/qeval", realm+".TotalSupply()");
    const match = /^\((\d+) int64\)$/.exec(raw);
    if (!match || Number(match[1]) > 3333) throw Error("Invalid Guardians supply.");
    total=Number(match[1]);
    end = Math.min(total, ceiling);
  } else {
    let low = after, high = ceiling;
    while (low < high) {
      const id = Math.ceil((low + high) / 2);
      try {
        const raw = await read(config.rpc, "vm/qeval", realm+'.OwnerOf("'+id+'")');
        if (!/^\("g1[a-z0-9]{38}" (?:\.uverse\.)?address\)$/.test(raw)) throw Error("Invalid owner response.");
        low = id;
      } catch (error) {
        if (!/invalid token id/i.test(error.message)) throw error;
        high = id - 1;
      }
    }
    end = low;
  }
  const last = Math.min(end, after + pageSize);
  const ids = [];
  for (let id = after + 1; id <= last; id++) ids.push(String(id));
  return {collection, ids, nextAfter:end > last ? last : null, ...(total===undefined?{}:{total})};
}
