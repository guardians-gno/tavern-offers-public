package guardians

import (
	"chain"
	"chain/banker"
	"testing"
	"time"
	"gno.land/p/nt/avl/v0"
	"gno.land/p/nt/grc721/v0"
	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

func setupOpenEndedLaunch(cur realm) address {
	token, ledger = grc721.NewToken(collectionName, collectionSymbol, 0, cur)
	callerTeller = ledger.CallerTeller()
	attachExtensions(ledger)
	saleConfig = saleConfiguration{}
	saleConfigured = false
	salePaused = true
	allowlistRoot = ""
	allowlistRootLocked = false
	allowlistMintedByWallet = avl.Tree{}
	publicMintedByWallet = avl.Tree{}
	allowlistMintedSupply = 0
	allowlistReserveReleased = false
	revealState = revealStateVeiled
	revealTarget = 0
	revealProcessed = 0
	alice := testutils.TestAddress("launch-alice")
	testing.SetRealm(testing.NewUserRealm(localAdmin))
	testing.SetOriginCaller(localAdmin)
	SetVeiledURI(cross(cur), "ipfs://launch-test/metadata.json")
	ConfigureReveal(cross(cur), hashBytes([]byte("launch-test")), ComputeRevealCommitment(testRevealSecret), "ipfs://launch-final/", time.Now().Unix()+100000)
	SetAllowlistRoot(cross(cur), AllowlistLeaf(alice, 1, 0))
	start := time.Now().Unix()-100
	ConfigureSale(cross(cur), start, 0, start, 0, 0, 55000000, 1, 20, localAdmin)
	SetSalePaused(cross(cur), false)
	return alice
}

func TestLaunchPublic20At55GnotAndIndependentFreeClaim(cur realm, t *testing.T) {
	alice := setupOpenEndedLaunch(cur)
	if PublicPrice()!=55000000 || PublicWalletLimit()!=20 || PublicEnd()!=0 || NextSaleTimestamp()!=0 { t.Fatal("launch terms incorrect") }
	if SalePhase()!=salePhaseOpen || SalePhaseAt(time.Now().Unix()+31536000)!=salePhaseOpen { t.Fatal("open-ended sale closed unexpectedly") }
	pool := chain.PackageAddress("gno.land/r/guardians")
	bank := banker.NewReadonlyBanker()
	before := bank.GetCoin(localAdmin, "ugnot")
	testing.IssueCoins(pool, chain.NewCoins(chain.NewCoin("ugnot", 1100000000)))
	testing.SetRealm(testing.NewUserRealm(alice))
	testing.SetOriginCaller(alice)
	testing.SetOriginSend(chain.Coins{})
	MintAllowlist(cross(cur), 1, 1, 0, "")
	testing.SetOriginSend(chain.NewCoins(chain.NewCoin("ugnot", 1099999999)))
	uassert.AbortsWithMessage(t,cur,"guardians: exact payment required: 1100000000ugnot",func(){MintPublic(cross(cur),20)})
	if PublicMinted(alice)!=0 || TotalSupply()!=1 { t.Fatal("underpayment changed counters or supply") }
	testing.SetOriginSend(chain.NewCoins(chain.NewCoin("ugnot", 1100000000)))
	MintPublic(cross(cur), 20)
	if PublicMinted(alice)!=20 || AllowlistMinted(alice)!=1 || TotalSupply()!=21 { t.Fatal("free and paid allowances were not independent") }
	if bank.GetCoin(localAdmin,"ugnot")!=before+1100000000 { t.Fatal("20 NFT purchase payment incorrect") }
	testing.SetOriginSend(chain.NewCoins(chain.NewCoin("ugnot",55000000)))
	uassert.AbortsWithMessage(t,cur,"guardians: wallet mint limit exceeded",func(){MintPublic(cross(cur),1)})
	if TotalSupply()!=21 { t.Fatal("over-limit purchase changed supply") }
}

func TestOpenEndDoesNotUnlockRevealAndDeadlineCanBeAnnounced(cur realm, t *testing.T) {
	alice := setupOpenEndedLaunch(cur)
	testing.SetRealm(testing.NewUserRealm(alice)); testing.SetOriginCaller(alice)
	testing.SetOriginSend(chain.Coins{})
	MintAllowlist(cross(cur),1,1,0,"")
	uassert.AbortsWithMessage(t,cur,"guardians: restricted access",func(){Reveal(cross(cur),testRevealSecret)})
	uassert.AbortsWithMessage(t,cur,"guardians: restricted access",func(){SetPublicEnd(cross(cur),time.Now().Unix()+3600)})
	testing.SetRealm(testing.NewUserRealm(localAdmin)); testing.SetOriginCaller(localAdmin)
	uassert.AbortsWithMessage(t,cur,"guardians: public sale has not ended",func(){Reveal(cross(cur),testRevealSecret)})
	end := time.Now().Unix()+3600
	SetPublicEnd(cross(cur),end)
	if PublicEnd()!=end || NextSaleTimestamp()!=end || SalePhaseAt(end-1)!=salePhaseOpen || SalePhaseAt(end)!=salePhaseClosed { t.Fatal("deadline boundaries incorrect") }
	if PublicPrice()!=55000000 || PublicMinted(alice)!=0 || AllowlistMinted(alice)!=1 { t.Fatal("announcing end changed sale terms/counters") }
	uassert.AbortsWithMessage(t,cur,"guardians: invalid public end timestamp",func(){SetPublicEnd(cross(cur),0)})
	SetPublicEnd(cross(cur),time.Now().Unix())
	if SalePhase()!=salePhaseClosed { t.Fatal("operator close did not close both phases") }
	uassert.AbortsWithMessage(t,cur,"guardians: closed sale cannot be reopened",func(){SetPublicEnd(cross(cur),end)})
	testing.SetRealm(testing.NewUserRealm(alice)); testing.SetOriginCaller(alice)
	uassert.AbortsWithMessage(t,cur,"guardians: restricted access",func(){Reveal(cross(cur),testRevealSecret)})
	if RevealState()!=revealStateCommitted { t.Fatal("sale end automatically revealed collection") }
	testing.SetRealm(testing.NewUserRealm(localAdmin)); testing.SetOriginCaller(localAdmin)
	Reveal(cross(cur),testRevealSecret)
	if RevealState()!=revealStateRevealing { t.Fatal("closed sale could not reveal") }
}

func TestLaunchStartBoundaryAndScheduleValidation(cur realm, t *testing.T) {
	setupOpenEndedLaunch(cur)
	testing.SetRealm(testing.NewUserRealm(localAdmin)); testing.SetOriginCaller(localAdmin)
	SetSalePaused(cross(cur),true)
	start := int64(1792108800)
	ConfigureSale(cross(cur),start,0,start,0,0,55000000,1,20,localAdmin)
	SetSalePaused(cross(cur),false)
	if SalePhaseAt(start-1)!=salePhaseClosed || SalePhaseAt(start)!=salePhaseOpen || SalePhaseAt(start+86400000)!=salePhaseOpen { t.Fatal("launch timestamp/open-ended boundary incorrect") }
	if !validSaleSchedule(start,0,start,0) || validSaleSchedule(start,-1,start,0) || validSaleSchedule(start,0,start,start) { t.Fatal("invalid zero/negative end handling") }
}

func TestOneButtonCombinedFreeAndPublicMint(cur realm, t *testing.T) {
	alice := setupOpenEndedLaunch(cur)
	pool := chain.PackageAddress("gno.land/r/guardians")
	bank := banker.NewReadonlyBanker()
	before := bank.GetCoin(localAdmin,"ugnot")
	testing.IssueCoins(pool,chain.NewCoins(chain.NewCoin("ugnot",1100000000)))
	testing.SetRealm(testing.NewUserRealm(alice)); testing.SetOriginCaller(alice)
	testing.SetOriginSend(chain.NewCoins(chain.NewCoin("ugnot",1099999999)))
	uassert.AbortsWithMessage(t,cur,"guardians: exact payment required: 1100000000ugnot",func(){Mint(cross(cur),1,20,1,0,"")})
	if TotalSupply()!=0 || AllowlistMinted(alice)!=0 || PublicMinted(alice)!=0 { t.Fatal("rejected mixed mint changed supply/counters") }
	testing.SetOriginSend(chain.NewCoins(chain.NewCoin("ugnot",1100000000)))
	Mint(cross(cur),1,20,1,0,"")
	if TotalSupply()!=21 || AllowlistMinted(alice)!=1 || PublicMinted(alice)!=20 { t.Fatal("combined allowance not enforced independently") }
	if bank.GetCoin(localAdmin,"ugnot")!=before+1100000000 { t.Fatal("combined mint did not forward exactly the paid portion") }
	uassert.AbortsWithMessage(t,cur,"guardians: wallet mint limit exceeded",func(){Mint(cross(cur),0,1,0,0,"")})
	if TotalSupply()!=21 { t.Fatal("21st public purchase changed supply") }
}

func TestCombinedFreeOnlyAndInvalidProof(cur realm, t *testing.T) {
	alice := setupOpenEndedLaunch(cur)
	testing.SetRealm(testing.NewUserRealm(alice)); testing.SetOriginCaller(alice)
	testing.SetOriginSend(chain.Coins{})
	uassert.AbortsWithMessage(t,cur,"guardians: invalid free-mint proof",func(){Mint(cross(cur),1,0,1,0,"invalid")})
	testing.SetOriginSend(chain.NewCoins(chain.NewCoin("ugnot",1)))
	uassert.AbortsWithMessage(t,cur,"guardians: free mint must not include payment",func(){Mint(cross(cur),1,0,1,0,"")})
	testing.SetOriginSend(chain.Coins{})
	Mint(cross(cur),1,0,1,0,"")
	if TotalSupply()!=1 || AllowlistMinted(alice)!=1 || PublicMinted(alice)!=0 { t.Fatal("free claim changed paid counter") }
	uassert.AbortsWithMessage(t,cur,"guardians: invalid free/paid quantity",func(){Mint(cross(cur),0,21,0,0,"")})
}
