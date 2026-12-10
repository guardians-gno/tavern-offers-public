package guardians

import (
	"chain"
	"chain/banker"
	"testing"
	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

func fillPublicInventoryForTest(to address, remaining int64) {
	for PublicMintableSupply() > remaining {
		quantity := int(PublicMintableSupply()-remaining)
		if quantity > maxMintBatch { quantity = maxMintBatch }
		mintTokens(to,quantity)
	}
}

func TestReservedStockRejectsPaidAndMixedMintButAllowsFreeClaim(cur realm, t *testing.T) {
	alice := setupOpenEndedLaunch(cur)
	if AllowlistReservedSupply()!=369 || AllowlistReserveRemaining()!=369 || PublicMintableSupply()!=2964 { t.Fatal("initial reserve incorrect") }
	fillPublicInventoryForTest(localAdmin,1)
	bob := testutils.TestAddress("reserve-buyer-bob")
	carol := testutils.TestAddress("reserve-buyer-carol")
	pool := chain.PackageAddress("gno.land/r/guardians")
	testing.IssueCoins(pool,chain.NewCoins(chain.NewCoin("ugnot",55000000)))
	testing.SetRealm(testing.NewUserRealm(bob)); testing.SetOriginCaller(bob)
	testing.SetOriginSend(chain.NewCoins(chain.NewCoin("ugnot",55000000)))
	MintPublic(cross(cur),1)
	if TotalSupply()!=2964 || PublicMintableSupply()!=0 || AllowlistReserveRemaining()!=369 { t.Fatal("last public mint consumed protected supply") }
	bank := banker.NewReadonlyBanker()
	before := bank.GetCoin(localAdmin,"ugnot")
	testing.SetRealm(testing.NewUserRealm(carol)); testing.SetOriginCaller(carol)
	uassert.AbortsWithMessage(t,cur,"guardians: remaining supply is reserved for whitelist claims",func(){MintPublic(cross(cur),1)})
	testing.SetRealm(testing.NewUserRealm(alice)); testing.SetOriginCaller(alice)
	uassert.AbortsWithMessage(t,cur,"guardians: remaining supply is reserved for whitelist claims",func(){Mint(cross(cur),1,1,1,0,"")})
	if AllowlistMinted(alice)!=0 || AllowlistMintedSupply()!=0 || TotalSupply()!=2964 || bank.GetCoin(localAdmin,"ugnot")!=before { t.Fatal("rejected race consumed a free claim, supply, or purchase payment") }
	testing.SetOriginSend(chain.Coins{})
	Mint(cross(cur),1,0,1,0,"")
	if AllowlistMintedSupply()!=1 || AllowlistReserveRemaining()!=368 || PublicMintableSupply()!=0 || TotalSupply()!=2965 { t.Fatal("free claim did not consume only its protected slot") }
}

func TestReserveReleaseAdminOnlyOneWayAndKeepsFreeEntitlement(cur realm,t *testing.T) {
	alice := setupOpenEndedLaunch(cur)
	fillPublicInventoryForTest(localAdmin,0)
	testing.SetRealm(testing.NewUserRealm(alice)); testing.SetOriginCaller(alice)
	uassert.AbortsWithMessage(t,cur,"guardians: restricted access",func(){ReleaseAllowlistReserve(cross(cur))})
	if AllowlistReserveReleased() || AllowlistReserveRemaining()!=369 { t.Fatal("unauthorized release changed reserve") }
	testing.SetRealm(testing.NewUserRealm(localAdmin)); testing.SetOriginCaller(localAdmin)
	root := AllowlistRoot()
	ReleaseAllowlistReserve(cross(cur))
	if !AllowlistReserveReleased() || AllowlistReserveRemaining()!=0 || PublicMintableSupply()!=369 || AllowlistUnclaimedSupply()!=369 || AllowlistRoot()!=root { t.Fatal("release changed entitlements or inventory incorrectly") }
	uassert.AbortsWithMessage(t,cur,"guardians: reserve already released",func(){ReleaseAllowlistReserve(cross(cur))})
	testing.SetRealm(testing.NewUserRealm(alice)); testing.SetOriginCaller(alice)
	testing.SetOriginSend(chain.Coins{})
	Mint(cross(cur),1,0,1,0,"")
	if PublicMintableSupply()!=368 || AllowlistMinted(alice)!=1 || PublicMinted(alice)!=0 || TotalSupply()!=2965 { t.Fatal("free entitlement lost after reserve release") }
}

func TestAdminMintAlsoCannotConsumeWhitelistReserve(cur realm,t *testing.T) {
	setupOpenEndedLaunch(cur)
	fillPublicInventoryForTest(localAdmin,0)
	// Simulate a pre-activation reserve mint path without changing inventory.
	salePaused=true
	allowlistRootLocked=false
	testing.SetRealm(testing.NewUserRealm(localAdmin)); testing.SetOriginCaller(localAdmin)
	uassert.AbortsWithMessage(t,cur,"guardians: remaining supply is reserved for whitelist claims",func(){AdminMint(cross(cur),localAdmin,1)})
	if TotalSupply()!=2964 || AllowlistReserveRemaining()!=369 { t.Fatal("admin mint consumed protected inventory") }
}
