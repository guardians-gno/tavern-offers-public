export const deployer = "g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd";
const namespace = "gno.land/r/"+deployer+"/tavern_v1";
export const onyx = {
  chain: "onyx-1",
  rpc: "https://rpc.onyx.testnets.gno.land:443",
  realms: {
    guardians: namespace+"/guardians",
    stamps: namespace+"/tavern_stamps",
    book: namespace+"/tavern_offers"
  }
};
