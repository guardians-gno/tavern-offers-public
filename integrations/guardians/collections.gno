package tavern_offers

import "gno.land/r/g1nmqhha0ua730vejxqhrelldm4pga5j5ptle5ea/guardians"

// This build settles only NFTs issued by the original Guardians realm.
func requireGuardians(collection string) {
	if collection != "guardians" {
		panic("unsupported collection")
	}
}

func ownerOf(collection, id string) address {
	requireGuardians(collection)
	return guardians.OwnerOf(id)
}

func deliver(cur realm, collection, id string, to address) {
	requireGuardians(collection)
	guardians.TransferFrom(cross(cur), Address(), to, id)
}

func royalty(collection, id string, gross int64) (address, int64) {
	requireGuardians(collection)
	return guardians.RoyaltyInfo(id, gross)
}
