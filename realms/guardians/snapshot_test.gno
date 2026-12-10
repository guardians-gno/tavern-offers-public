package guardians

import (
	"strings"
	"testing"
)

func TestProductionSnapshotsExposeConsistentInventoryAndWalletCounters(cur realm,t *testing.T) {
	alice := setupOpenEndedLaunch(cur)
	snapshot := SaleSnapshot()
	for _, field := range []string{`"version":"GUARDIANS_MAINNET_V1"`,`"configured":true`,`"paused":false`,`"supply":0`,`"reserveCapacity":369`,`"freeMintedSupply":0`,`"reserveReleased":false`,`"protectedRemaining":369`,`"publicAvailable":2964`,`"endsAt":0`,`"priceUgnot":55000000`,`"publicLimit":20`,`"freeLimit":1`} {
		if !strings.Contains(snapshot,field) { t.Fatal("missing or malformed snapshot field: "+field) }
	}
	if strings.Contains(snapshot,"%!") || !strings.HasPrefix(snapshot,"{") || !strings.HasSuffix(snapshot,"}") { t.Fatal("snapshot formatting failed") }
	if WalletSnapshot(alice)!=`{"freeMinted":0,"paidMinted":0,"balance":0}` { t.Fatal("wallet snapshot is not consistent") }
}
