import {deployer, onyx} from "../releases/onyx-v1/network.mjs";
import {candidateNamespace as namespace} from "../web/trade.mjs";
export const candidateRealms = {
  guardians: onyx.realms.guardians,
  stamps: namespace+"/tavern_stamps",
  foo721: namespace+"/foo721",
  eventix: namespace+"/eventix",
  book: namespace+"/tavern_offers"
};

export const demoWallets = {
  sampleOwner: "g1xw88mdn6yhze4kn8qa6vppjzchmd0n873fmvsv",
  reviewer: deployer
};
