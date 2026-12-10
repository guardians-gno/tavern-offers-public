import {candidateNamespace} from "./trade.mjs";

const status = document.querySelector("#current-owner");
const refresh = document.querySelector("#refresh-owner");
async function readOwner() {
  refresh.disabled = true;
  status.textContent = "Checking the NFT ledger…";
  try {
    const params = new URLSearchParams({collection:"foo721", id:"1", book:candidateNamespace + "/tavern_offers"});
    const response = await fetch("/state?" + params, {cache:"no-store"});
    if (!response.ok) throw Error();
    const {owner} = await response.json();
    if (!/^g1[a-z0-9]{38}$/.test(owner)) throw Error();
    status.textContent = owner;
  } catch {
    status.textContent = "Current owner unavailable. Refresh to try again.";
  } finally {
    refresh.disabled = false;
  }
}
refresh.addEventListener("click", readOwner);
void readOwner();
