package guardians

import (
	"chain"
	"chain/banker"
	"strings"
	"testing"
	"time"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

const testRevealSecret = "guardians-test-reveal-secret"

func TestCollectionConfiguration(cur realm, t *testing.T) {
	if got := Status(); got != "REVEAL_ENGINE_READY" {
		t.Fatalf("Status() = %q, want REVEAL_ENGINE_READY", got)
	}
	if got := Name(); got != "Guardians" {
		t.Fatalf("Name() = %q, want Guardians", got)
	}
	if got := Symbol(); got != "GUARDIANS" {
		t.Fatalf("Symbol() = %q, want GUARDIANS", got)
	}
	if got := MaxSupply(); got != 3333 {
		t.Fatalf("MaxSupply() = %d, want 3333", got)
	}
	if got := TotalSupply(); got != 0 {
		t.Fatalf("TotalSupply() = %d, want 0", got)
	}
	if got := CollectionID(); got != "gno.land/r/guardians.GUARDIANS.0000000" {
		t.Fatalf("CollectionID() = %q", got)
	}
	if got := RevealState(); got != "VEILED" {
		t.Fatalf("RevealState() = %q, want VEILED", got)
	}
	if got := RoyaltyMaxBps(); got != 1000 {
		t.Fatalf("RoyaltyMaxBps() = %d, want 1000", got)
	}
	receiver, bps := DefaultRoyalty()
	if receiver != localAdmin || bps != 400 {
		t.Fatalf("DefaultRoyalty() = (%s, %d), want (%s, 400)", receiver, bps, localAdmin)
	}

	testing.SetRealm(testing.NewUserRealm(localAdmin))
	testing.SetOriginCaller(localAdmin)
	marketplace := testutils.TestAddress("official-marketplace")
	SetAuthorizedMarketplace(cross(cur), marketplace)
	if AuthorizedMarketplace() != marketplace {
		t.Fatal("authorized marketplace was not stored")
	}
	SetVeiledURI(cross(cur), "ipfs://test-veiled/metadata.json")
	if got := VeiledURI(); got != "ipfs://test-veiled/metadata.json" {
		t.Fatalf("VeiledURI() = %q after configuration", got)
	}
	provenance := hashBytes([]byte("test ordered manifest"))
	commitment := ComputeRevealCommitment(testRevealSecret)
	ConfigureReveal(
		cross(cur),
		provenance,
		commitment,
		"ipfs://test-final/metadata/",
		time.Now().Unix()+10000,
	)
	if got := RevealState(); got != revealStateCommitted {
		t.Fatalf("RevealState() = %q, want REVEAL_COMMITTED", got)
	}
	if ProvenanceRoot() != provenance || RevealCommitment() != commitment {
		t.Fatal("reveal commitments were not stored")
	}
}

func TestAdminMintAndTransfer(cur realm, t *testing.T) {
	alice := testutils.TestAddress("alice")
	bob := testutils.TestAddress("bob")

	testing.SetOriginCaller(localAdmin)
	AdminMint(cross(cur), alice, 2)

	if got := TotalSupply(); got != 2 {
		t.Fatalf("TotalSupply() = %d, want 2", got)
	}
	if got := BalanceOf(alice); got != 2 {
		t.Fatalf("BalanceOf(alice) = %d, want 2", got)
	}
	if got := OwnerOf("1"); got != alice {
		t.Fatalf("OwnerOf(1) = %s, want %s", got, alice)
	}
	if got := EnumerableSupply(); got != 2 {
		t.Fatalf("EnumerableSupply() = %d, want 2", got)
	}
	if got := TokenByIndex(0); got != "1" {
		t.Fatalf("TokenByIndex(0) = %q, want 1", got)
	}
	if got := TokenOfOwnerByIndex(alice, 1); got != "2" {
		t.Fatalf("TokenOfOwnerByIndex(alice, 1) = %q, want 2", got)
	}
	if got := TokenURI("1"); got != VeiledURI() {
		t.Fatalf("TokenURI(1) = %q, want %q", got, VeiledURI())
	}
	receiver, royaltyAmount := RoyaltyInfo("1", 10000)
	if receiver != localAdmin || royaltyAmount != 400 {
		t.Fatalf("RoyaltyInfo(1, 10000) = (%s, %d), want (%s, 400)", receiver, royaltyAmount, localAdmin)
	}

	testing.SetOriginCaller(alice)
	TransferFrom(cross(cur), alice, bob, "1")

	if got := OwnerOf("1"); got != bob {
		t.Fatalf("OwnerOf(1) after transfer = %s, want %s", got, bob)
	}
	if got := BalanceOf(alice); got != 1 {
		t.Fatalf("BalanceOf(alice) after transfer = %d, want 1", got)
	}
	if got := BalanceOf(bob); got != 1 {
		t.Fatalf("BalanceOf(bob) after transfer = %d, want 1", got)
	}
	if got := TokenOfOwnerByIndex(bob, 0); got != "1" {
		t.Fatalf("TokenOfOwnerByIndex(bob, 0) = %q, want 1", got)
	}

	// An approved third-party operator cannot bypass official marketplace
	// settlement through the public TransferFrom facade.
	testing.SetRealm(testing.NewUserRealm(alice))
	testing.SetOriginCaller(alice)
	Approve(cross(cur), bob, "2")
	testing.SetRealm(testing.NewUserRealm(bob))
	testing.SetOriginCaller(bob)
	uassert.AbortsWithMessage(t, cur, "guardians: operator transfers require marketplace settlement", func() {
		TransferFrom(cross(cur), alice, bob, "2")
	})
	if OwnerOf("2") != alice {
		t.Fatal("operator bypass changed token ownership")
	}

	if canConfigureVeiledURI("ipfs://too-late/metadata.json", TotalSupply()) {
		t.Fatal("veiled uri must be locked after the first mint")
	}
	if validRoyaltyBps(royaltyMaxBps + 1) {
		t.Fatal("royalty above collection cap must be rejected")
	}
}

func TestAdminPolicy(t *testing.T) {
	alice := testutils.TestAddress("alice")
	if !isAdmin(localAdmin) {
		t.Fatal("configured local admin must be authorized")
	}
	if isAdmin(alice) {
		t.Fatal("non-admin address must not be authorized")
	}
}

func TestMintQuantityPolicy(t *testing.T) {
	if validMintQuantity(-1) || validMintQuantity(0) {
		t.Fatal("zero and negative quantities must be rejected")
	}
	if !validMintQuantity(1) || !validMintQuantity(maxMintBatch) {
		t.Fatal("valid batch quantities must be accepted")
	}
	if validMintQuantity(maxMintBatch + 1) {
		t.Fatal("quantity above max batch must be rejected")
	}
}

func TestSaleConfigurationAndPublicMint(cur realm, t *testing.T) {
	now := time.Now().Unix()
	allowlistStart := now - 300
	allowlistEnd := now - 200
	publicStart := now - 100
	publicEnd := now + 3600

	testing.SetRealm(testing.NewUserRealm(localAdmin))
	testing.SetOriginCaller(localAdmin)
	allowlistAlice := testutils.TestAddress("allowlist-alice")
	allowlistBob := testutils.TestAddress("allowlist-bob")
	allowlistAliceLeaf := AllowlistLeaf(allowlistAlice, 1, 0)
	allowlistBobLeaf := AllowlistLeaf(allowlistBob, 1, 0)
	SetAllowlistRoot(cross(cur), hashMerklePair(allowlistAliceLeaf, allowlistBobLeaf))
	ConfigureSale(
		cross(cur),
		allowlistStart, allowlistEnd,
		publicStart, publicEnd,
		0, 200,
		1, 3,
		localAdmin,
	)
	SetSalePaused(cross(cur), false)

	if SalePaused() || !SaleConfigured() {
		t.Fatal("configured sale must be active")
	}
	if !AllowlistRootLocked() {
		t.Fatal("first sale activation must lock the allowlist root")
	}
	if got := SalePhaseAt(allowlistStart); got != salePhaseAllowlist {
		t.Fatalf("SalePhaseAt(allowlistStart) = %q", got)
	}
	if got := SalePhaseAt(allowlistEnd); got != salePhaseClosed {
		t.Fatalf("SalePhaseAt(gap) = %q, want CLOSED", got)
	}
	if got := SalePhase(); got != salePhasePublic {
		t.Fatalf("SalePhase() = %q, want PUBLIC", got)
	}
	if got := NextSaleTimestamp(); got != publicEnd {
		t.Fatalf("NextSaleTimestamp() = %d, want %d", got, publicEnd)
	}
	if PublicPrice() != 200 || PublicWalletLimit() != 3 {
		t.Fatal("public sale terms were not stored")
	}

	alice := testutils.TestAddress("sale-alice")
	realmAddress := chain.PackageAddress("gno.land/r/guardians")
	payment := chain.NewCoins(chain.NewCoin(saleDenom, 400))
	readonlyBanker := banker.NewReadonlyBanker()
	treasuryBefore := readonlyBanker.GetCoin(localAdmin, saleDenom)
	startingSupply := TotalSupply()

	testing.IssueCoins(realmAddress, chain.NewCoins(chain.NewCoin(saleDenom, 600)))
	testing.SetRealm(testing.NewUserRealm(alice))
	testing.SetOriginCaller(alice)
	testing.SetOriginSend(payment)
	MintPublic(cross(cur), 2)

	if got := PublicMinted(alice); got != 2 {
		t.Fatalf("PublicMinted(alice) = %d, want 2", got)
	}
	if got := TotalSupply(); got != startingSupply+2 {
		t.Fatalf("TotalSupply() = %d, want %d", got, startingSupply+2)
	}
	if got := readonlyBanker.GetCoin(localAdmin, saleDenom); got != treasuryBefore+400 {
		t.Fatalf("treasury balance = %d, want %d", got, treasuryBefore+400)
	}
	if got := readonlyBanker.GetCoin(realmAddress, saleDenom); got != 200 {
		t.Fatalf("realm balance = %d, want 200 before final mint", got)
	}

	testing.SetOriginSend(chain.NewCoins(chain.NewCoin(saleDenom, 200)))
	MintPublic(cross(cur), 1)
	if got := PublicMinted(alice); got != 3 {
		t.Fatalf("PublicMinted(alice) = %d, want 3", got)
	}
	if got := readonlyBanker.GetCoin(localAdmin, saleDenom); got != treasuryBefore+600 {
		t.Fatalf("treasury balance = %d, want %d", got, treasuryBefore+600)
	}
	if got := readonlyBanker.GetCoin(realmAddress, saleDenom); got != 0 {
		t.Fatalf("realm retained %d ugnot after forwarding", got)
	}

	testing.SetOriginSend(chain.NewCoins(chain.NewCoin(saleDenom, 200)))
	uassert.AbortsWithMessage(t, cur, "guardians: wallet mint limit exceeded", func() {
		MintPublic(cross(cur), 1)
	})

	bob := testutils.TestAddress("sale-bob")
	testing.SetRealm(testing.NewUserRealm(bob))
	testing.SetOriginCaller(bob)
	testing.SetOriginSend(chain.NewCoins(chain.NewCoin(saleDenom, 399)))
	uassert.AbortsWithMessage(t, cur, "guardians: exact payment required: 400ugnot", func() {
		MintPublic(cross(cur), 2)
	})

	testing.SetRealm(testing.NewUserRealm(localAdmin))
	testing.SetOriginCaller(localAdmin)
	SetSalePaused(cross(cur), true)
	if got := SalePhase(); got != salePhaseClosed {
		t.Fatalf("SalePhase() after pause = %q, want CLOSED", got)
	}
	uassert.AbortsWithMessage(t, cur, "guardians: admin mint is locked after sale activation", func() {
		AdminMint(cross(cur), localAdmin, 1)
	})
}

func TestAllowlistMint(cur realm, t *testing.T) {
	now := time.Now().Unix()
	allowlistStart := now - 100
	allowlistEnd := now + 1000
	publicStart := now + 1100
	publicEnd := now + 2200

	testing.SetRealm(testing.NewUserRealm(localAdmin))
	testing.SetOriginCaller(localAdmin)
	ConfigureSale(
		cross(cur),
		allowlistStart, allowlistEnd,
		publicStart, publicEnd,
		0, 200,
		1, 3,
		localAdmin,
	)
	SetSalePaused(cross(cur), false)

	alice := testutils.TestAddress("allowlist-alice")
	bob := testutils.TestAddress("allowlist-bob")
	aliceLeaf := AllowlistLeaf(alice, 1, 0)
	bobLeaf := AllowlistLeaf(bob, 1, 0)
	wantRoot := hashMerklePair(aliceLeaf, bobLeaf)
	if AllowlistRoot() != wantRoot {
		t.Fatalf("AllowlistRoot() = %q, want %q", AllowlistRoot(), wantRoot)
	}
	if !VerifyAllowlist(alice, 1, 0, bobLeaf) {
		t.Fatal("valid allowlist proof was rejected")
	}
	if VerifyAllowlist(alice, 1, 1, bobLeaf) {
		t.Fatal("proof must be bound to its unit price")
	}

	readonlyBanker := banker.NewReadonlyBanker()
	treasuryBefore := readonlyBanker.GetCoin(localAdmin, saleDenom)
	startingSupply := TotalSupply()

	testing.SetRealm(testing.NewUserRealm(alice))
	testing.SetOriginCaller(alice)
	testing.SetOriginSend(chain.Coins{})
	MintAllowlist(cross(cur), 1, 1, 0, bobLeaf)

	if got := AllowlistMinted(alice); got != 1 {
		t.Fatalf("AllowlistMinted(alice) = %d, want 1", got)
	}
	if got := TotalSupply(); got != startingSupply+1 {
		t.Fatalf("TotalSupply() = %d, want %d", got, startingSupply+1)
	}
	if got := readonlyBanker.GetCoin(localAdmin, saleDenom); got != treasuryBefore {
		t.Fatalf("free allowlist mint changed treasury balance: %d", got)
	}

	testing.SetOriginSend(chain.Coins{})
	uassert.AbortsWithMessage(t, cur, "guardians: wallet mint limit exceeded", func() {
		MintAllowlist(cross(cur), 1, 1, 0, bobLeaf)
	})

	testing.SetRealm(testing.NewUserRealm(bob))
	testing.SetOriginCaller(bob)
	testing.SetOriginSend(chain.Coins{})
	uassert.AbortsWithMessage(t, cur, "guardians: invalid allowlist proof", func() {
		MintAllowlist(cross(cur), 1, 1, 0, strings.Repeat("0", 64))
	})

	testing.SetRealm(testing.NewUserRealm(localAdmin))
	testing.SetOriginCaller(localAdmin)
	SetSalePaused(cross(cur), true)
	uassert.AbortsWithMessage(t, cur, "guardians: allowlist root is locked", func() {
		SetAllowlistRoot(cross(cur), aliceLeaf)
	})
}

func TestRevealWorkflow(cur realm, t *testing.T) {
	now := time.Now().Unix()
	testing.SetRealm(testing.NewUserRealm(localAdmin))
	testing.SetOriginCaller(localAdmin)
	ConfigureSale(
		cross(cur),
		now-400, now-300,
		now-200, now-100,
		100, 200,
		2, 2,
		localAdmin,
	)

	uassert.AbortsWithMessage(t, cur, "guardians: reveal secret does not match commitment", func() {
		Reveal(cross(cur), "incorrect-test-secret")
	})
	Reveal(cross(cur), testRevealSecret)
	if got := RevealState(); got != revealStateRevealing {
		t.Fatalf("RevealState() = %q, want REVEALING", got)
	}
	if RevealTarget() != TotalSupply() || RevealProcessed() != 0 {
		t.Fatal("reveal target/progress was initialized incorrectly")
	}
	if gcd(permutationA, maxSupply) != 1 {
		t.Fatalf("permutation multiplier %d is not coprime to %d", permutationA, maxSupply)
	}
	if MetadataID(1) == MetadataID(2) {
		t.Fatal("permutation mapped distinct token ids to the same metadata id")
	}

	firstMetadataID := MetadataID(1)
	ApplyRevealBatch(1, 2)
	wantFirstURI := FinalBaseURI() + metadataFilename(firstMetadataID)
	if got := TokenURI("1"); got != wantFirstURI {
		t.Fatalf("TokenURI(1) = %q, want %q", got, wantFirstURI)
	}
	if RevealProcessed() != 2 || RevealState() != revealStateRevealing {
		t.Fatal("partial reveal progress was not stored")
	}

	remaining := int(RevealTarget() - RevealProcessed())
	ApplyRevealBatch(RevealProcessed()+1, remaining)
	if RevealState() != revealStateRevealed || RevealProcessed() != RevealTarget() {
		t.Fatal("final reveal batch did not complete the reveal")
	}

	FreezeMetadata(cross(cur))
	if got := RevealState(); got != revealStateUnveiledFrozen {
		t.Fatalf("RevealState() = %q, want UNVEILED_FROZEN", got)
	}
	uassert.AbortsWithMessage(t, cur, "guardians: minting is closed after reveal starts", func() {
		AdminMint(cross(cur), localAdmin, 1)
	})
}

func TestMetadataFilenameMatchesIPFSRelease(t *testing.T) {
	if got := metadataFilename(1); got != "0001.json" {
		t.Fatalf("metadataFilename(1) = %q, want 0001.json", got)
	}
	if got := metadataFilename(maxSupply); got != "3333.json" {
		t.Fatalf("metadataFilename(maxSupply) = %q, want 3333.json", got)
	}
}

func TestSalePolicyValidation(t *testing.T) {
	if !validSaleSchedule(10, 20, 20, 30) {
		t.Fatal("contiguous allowlist and public schedule must be valid")
	}
	if validSaleSchedule(10, 9, 19, 30) {
		t.Fatal("an end before the start must be rejected")
	}
	if !validSalePrice(1) || validSalePrice(0) || !validAllowlistPrice(0) {
		t.Fatal("sale price validation failed")
	}
	if !validWalletLimit(1) || validWalletLimit(0) || validWalletLimit(3334) {
		t.Fatal("wallet limit validation failed")
	}
	if got := requiredPayment(200, 2); got != 400 {
		t.Fatalf("requiredPayment(200, 2) = %d, want 400", got)
	}
	if isExactPayment(chain.Coins{{Denom: "ugnot", Amount: 400}, {Denom: "foo", Amount: 1}}, 400) {
		t.Fatal("payment containing an additional denomination must be rejected")
	}
}

func TestRender(t *testing.T) {
	rendered := Render("")
	for _, want := range []string{"Guardians", "GUARDIANS", "Maximum supply", "3333", "Sale phase", "CLOSED", "REVEAL_ENGINE_READY"} {
		if !strings.Contains(rendered, want) {
			t.Fatalf("Render() missing %q: %q", want, rendered)
		}
	}

	if got := Render("missing"); got != "404\n" {
		t.Fatalf("Render(missing) = %q, want 404", got)
	}
}
